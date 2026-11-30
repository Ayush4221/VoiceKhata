import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;
import 'dart:typed_data';

import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:local_auth/local_auth.dart';
import 'package:material_ui/material_ui.dart';
import 'package:record/record.dart';
import 'package:url_launcher/url_launcher.dart';

import 'khata_api.dart';
import 'ledger_utils.dart';
import 'import_page.dart';

class KhataApp extends StatelessWidget {
  const KhataApp({super.key, required this.api});
  final KhataApi api;
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'Voice Khata',
    theme: ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(
        seedColor: const Color(0xff95452a),
        surface: const Color(0xfffaf6ee),
      ),
    ),
    home: KhataHome(api: api),
  );
}

class KhataHome extends StatefulWidget {
  const KhataHome({super.key, required this.api});
  final KhataApi api;
  @override
  State<KhataHome> createState() => _KhataHomeState();
}

class _KhataHomeState extends State<KhataHome> with WidgetsBindingObserver {
  static const _silenceLimitMs = 5000;
  static const _pcmBytesPerMs = 32;
  KhataApi get api => widget.api;
  final storage = const FlutterSecureStorage();
  final _recorder = AudioRecorder();
  final _tts = FlutterTts();
  final _email = TextEditingController(),
      _password = TextEditingController(),
      _shop = TextEditingController(),
      _command = TextEditingController();
  Json? profile, overview, statement, draft, prepared, pendingSave;
  List<Json> queue = [];
  List<dynamic> sessions = [];
  String status = '', confirmationKey = '', tab = 'Home';
  bool busy = false,
      booting = true,
      registering = false,
      recording = false,
      quiet = false,
      lockEnabled = false,
      locked = false,
      obscured = false;
  String? selected, activeQueued;
  DateTime? backgroundAt;
  Timer? recordingLimit;
  StreamSubscription<Uint8List>? audioStream;
  final _samples = BytesBuilder(copy: false);
  Uint8List? retryClip;
  Json? retryTurn;
  double noiseFloor = -55, level = 0;
  int lastSpeech = 0;
  bool heardSpeech = false;
  String transcript = '';
  bool offline = false;
  final _accountSearch = TextEditingController();
  final stopwatch = Stopwatch();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    unawaited(_restore());
  }

  Future<void> _restore() async {
    try {
      await api.restore();
      lockEnabled = await storage.read(key: 'app_lock') == 'true';
      locked = lockEnabled && api.signedIn;
      final cached = await storage.read(key: 'profile');
      if (api.signedIn && cached != null) {
        profile = jsonDecode(cached) as Json;
        queue = (jsonDecode(await storage.read(key: 'outbox') ?? '[]') as List)
            .cast<Json>();
        final dashboardCache = await storage.read(key: 'overview');
        if (dashboardCache != null) {
          overview = jsonDecode(dashboardCache) as Json;
        }
        final pending = await storage.read(key: 'pending_save');
        pendingSave = pending == null ? null : jsonDecode(pending) as Json;
      }
      if (api.signedIn && !locked) await refresh();
    } catch (e) {
      status = e.toString();
    } finally {
      if (mounted) setState(() => booting = false);
    }
  }

  Future<void> refresh() async {
    final current = await api.call('/session');
    profile = current;
    await storage.write(key: 'profile', value: jsonEncode(current));
    overview = await api.call('/dashboard');
    offline = false;
    await storage.write(key: 'overview', value: jsonEncode(overview));
    if (selected != null) {
      await openStatement(selected!);
    }
  }

  Future<void> run(Future<void> Function() action) async {
    if (busy) return;
    setState(() {
      busy = true;
      status = '';
    });
    try {
      await action();
    } on ApiError catch (e) {
      status = e.message;
      if (e.status == 401 &&
          (e.code == 'invalid' || e.code == 'refresh_reuse')) {
        await clearShop();
      }
    } catch (e) {
      offline = true;
      status = 'Server unavailable. Any cached balances may be out of date.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> clearShop() async {
    await api.forget();
    final existing = await storage.readAll();
    for (final key in existing.keys.where(
      (key) => key.startsWith('statement-'),
    )) {
      await storage.delete(key: key);
    }
    for (final key in [
      'profile',
      'outbox',
      'pending_save',
      'overview',
      'statement',
    ]) {
      await storage.delete(key: key);
    }
    profile = null;
    overview = null;
    statement = null;
    draft = null;
    prepared = null;
    pendingSave = null;
    selected = null;
    queue = [];
    retryClip = null;
    retryTurn = null;
    _samples.clear();
    transcript = '';
    activeQueued = null;
    sessions = [];
    tab = 'Home';
    locked = false;
  }

  void announce(String text) {
    status = text;
    if (!quiet && !recording && !locked && !obscured) {
      unawaited(
        _tts
            .setLanguage('hi-IN')
            .then((_) => _tts.speak(text))
            .then<void>((_) {})
            .catchError((Object _) {}),
      );
    }
  }

  Future<void> apply(Json data) async {
    final kind = data['kind'];
    if (kind == 'preview' || kind == 'clarification') {
      draft = data;
      confirmationKey = activeQueued ?? requestKey();
      tab = 'Voice';
    } else if (kind == 'receipt' || kind == 'reminder' || kind == 'cancelled') {
      draft = null;
      if (kind == 'reminder') prepared = data;
      if (activeQueued != null && kind != 'cancelled') {
        queue.removeWhere((item) => item['id'] == activeQueued);
        await storage.write(key: 'outbox', value: jsonEncode(queue));
      }
      pendingSave = null;
      await storage.delete(key: 'pending_save');
      activeQueued = null;
      if (kind == 'receipt') {
        status = '';
        transcript = '';
        if (mounted) {
          ScaffoldMessenger.of(context)
            ..hideCurrentSnackBar()
            ..showSnackBar(const SnackBar(content: Text('Entry saved.')));
        }
      }
      if (kind != 'cancelled') await refresh();
    }
    if (kind != 'receipt') announce(data['say'] as String? ?? '');
  }

  Future<void> persistPending() async {
    pendingSave = {
      'id': draft!['draftId'],
      'version': draft!['version'],
      'key': confirmationKey,
      'queued': activeQueued,
    };
    await storage.write(key: 'pending_save', value: jsonEncode(pendingSave));
  }

  Future<void> send({String? text, Uint8List? audio, Json? retryBody}) async {
    final body =
        retryBody ??
        <String, dynamic>{
          'clientTurnId': requestKey(),
          'text': text,
          'personId': selected,
          'draftId': draft?['draftId'],
          'version': draft?['version'],
          'key': confirmationKey,
          if (audio != null)
            'durationMs': ((audio.length - 44) ~/ _pcmBytesPerMs).clamp(
              1,
              15000,
            ),
        };
    if (draft?['kind'] == 'preview' &&
        (audio != null ||
            RegExp(
              r'^(haan|ha|yes|confirm|हाँ|हां)[.!?]?$',
              caseSensitive: false,
            ).hasMatch(text?.trim() ?? ''))) {
      await persistPending();
    }
    Json result;
    try {
      result = await api.call('/turns', body: body, audio: audio);
      retryClip = null;
      retryTurn = null;
    } catch (error) {
      if (audio != null && (error is! ApiError || error.status >= 500)) {
        retryClip = audio;
        retryTurn = body;
      }
      rethrow;
    }
    transcript = result['transcript'] as String? ?? '';
    if (result['kind'] == 'preview' || result['kind'] == 'clarification') {
      pendingSave = null;
      await storage.delete(key: 'pending_save');
    }
    await apply(result);
  }

  Future<void> confirm() async {
    await persistPending();
    await checkSave();
  }

  Future<void> checkSave() async {
    final pending = pendingSave!;
    final id = pending['id'];
    activeQueued = pending['queued'] as String?;
    final current = await api.call('/drafts/$id');
    if (current['receipt'] != null) {
      await apply(current['receipt'] as Json);
      return;
    }
    if (current['expired'] == true ||
        current['state'] != 'pending' ||
        current['draft']['version'] != pending['version']) {
      pendingSave = null;
      draft = null;
      await storage.delete(key: 'pending_save');
      status = 'This preview changed or expired. Start a new review.';
      return;
    }
    if (draft == null) {
      status = 'Entry is pending. Open it for a new review before saving.';
      pendingSave = null;
      await storage.delete(key: 'pending_save');
      return;
    }
    final receipt = await api.call(
      '/drafts/$id/confirm',
      body: {'version': pending['version']},
      key: pending['key'] as String,
    );
    await apply(receipt);
  }

  Future<void> capture() async {
    if (recording) {
      recordingLimit?.cancel();
      await _recorder.stop();
      await audioStream?.cancel();
      stopwatch.stop();
      setState(() => recording = false);
      final samples = _samples.takeBytes();
      if (samples.length < 350 * _pcmBytesPerMs ||
          (!heardSpeech && stopwatch.elapsedMilliseconds >= _silenceLimitMs)) {
        status = 'No speech heard. Please try again.';
        return;
      }
      final clipLength = heardSpeech
          ? math.min(samples.length, (lastSpeech + 750) * _pcmBytesPerMs)
          : samples.length;
      await send(audio: monoWav(Uint8List.sublistView(samples, 0, clipLength)));
      return;
    }
    if (profile?['speech'] != true) {
      status = 'Voice service is unavailable. Use the form or type a command.';
      return;
    }
    if (!await _recorder.hasPermission()) {
      status = 'Allow microphone access to record.';
      return;
    }
    await _tts.stop();
    await Future<void>.delayed(const Duration(milliseconds: 300));
    final stream = await _recorder.startStream(
      const RecordConfig(
        encoder: AudioEncoder.pcm16bits,
        sampleRate: 16000,
        numChannels: 1,
        bitRate: 64000,
      ),
    );
    stopwatch
      ..reset()
      ..start();
    recording = true;
    retryClip = null;
    retryTurn = null;
    _samples.clear();
    heardSpeech = false;
    lastSpeech = 0;
    noiseFloor = -55;
    level = 0;
    audioStream = stream.listen((chunk) {
      if (!recording || !mounted) return;
      if (_samples.length + chunk.length > 480000) {
        unawaited(run(capture));
        return;
      }
      _samples.add(chunk);
      final data = ByteData.sublistView(chunk);
      var sum = 0.0;
      for (var i = 0; i + 1 < data.lengthInBytes; i += 2) {
        final sample = data.getInt16(i, Endian.little) / 32768;
        sum += sample * sample;
      }
      final rms = math.sqrt(sum / math.max(1, chunk.length ~/ 2));
      final db = 20 * math.log(math.max(rms, 0.0001)) / math.ln10;
      final elapsed = stopwatch.elapsedMilliseconds;
      if (elapsed < 300) noiseFloor = math.max(noiseFloor, math.min(db, -32));
      if (elapsed >= 300 && db > math.max(noiseFloor + 8, -48)) {
        heardSpeech = true;
        lastSpeech = elapsed;
      }
      if (elapsed - lastSpeech >= _silenceLimitMs) unawaited(run(capture));
      setState(() => level = ((db + 60) / 60).clamp(0, 1).toDouble());
    });
    status = 'Listening. Tap stop when you finish.';
    recordingLimit = Timer(
      const Duration(seconds: 14),
      () => unawaited(run(capture)),
    );
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.hidden) {
      backgroundAt ??= DateTime.now();
      setState(() => obscured = true);
      if (recording) {
        recordingLimit?.cancel();
        unawaited(_recorder.cancel());
        unawaited(audioStream?.cancel());
        _samples.clear();
        recording = false;
        stopwatch.stop();
      }
      unawaited(_tts.stop());
    }
    if (state == AppLifecycleState.resumed) {
      setState(() {
        if (lockEnabled &&
            profile != null &&
            backgroundAt != null &&
            DateTime.now().difference(backgroundAt!).inSeconds >= 60) {
          locked = true;
        }
        backgroundAt = null;
        obscured = false;
      });
    }
  }

  Future<void> remember() async {
    final text = _command.text.trim();
    if (text.isEmpty) return;
    if (RegExp(
      r'^(haan|ha|yes|confirm|sahi hai|theek hai|हाँ|हां)[.!?]?$',
      caseSensitive: false,
    ).hasMatch(text)) {
      status = 'Queue the details of an entry, then review it online.';
      return;
    }
    await enqueue({'text': text});
    _command.clear();
    status = 'Saved on this phone. Open it for review when online.';
  }

  Future<void> enqueue(Json value) async {
    if (queue.length >= 100) {
      status = 'Review or discard waiting entries before adding more.';
      return;
    }
    queue.add({
      'id': requestKey(),
      'createdAt': DateTime.now().toUtc().toIso8601String(),
      ...value,
    });
    await storage.write(key: 'outbox', value: jsonEncode(queue));
    status = 'Waiting for review. The balance has not changed.';
  }

  Future<void> openStatement(String id) async {
    selected = id;
    final key = 'statement-$id';
    final cached = await storage.read(key: key);
    statement = cached == null ? null : jsonDecode(cached) as Json;
    try {
      statement = await api.call('/people/$id/statement');
      offline = false;
      await storage.write(key: key, value: jsonEncode(statement));
    } on ApiError {
      statement = null;
      rethrow;
    } catch (_) {
      offline = true;
      status = statement == null
          ? 'This account needs an internet connection.'
          : 'Showing the last synced statement.';
    }
  }

  String rupees(Object? paise) => formatPaise(paise);
  List<dynamic> get people => profile?['people'] as List? ?? [];
  Widget button(String text, Future<void> Function() action) => FilledButton(
    onPressed: busy ? null : () => run(action),
    child: Text(text),
  );
  Widget field(
    TextEditingController controller,
    String label, {
    bool secret = false,
  }) => TextField(
    controller: controller,
    obscureText: secret,
    decoration: InputDecoration(labelText: label),
  );

  Future<void> entryForm({Json? target, bool person = false}) async {
    if (draft != null) {
      setState(() => status = 'Finish or cancel your current review first.');
      return;
    }
    final first = TextEditingController(),
        second = TextEditingController(
          text: target == null
              ? ''
              : ((target['amount'] as num) / 100).toStringAsFixed(2),
        );
    String kind = 'sale';
    String date = businessDay(DateTime.now());
    final note = TextEditingController(text: target?['note'] as String? ?? '');
    final value = await showDialog<Json>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: Text(
          person
              ? 'Add account'
              : target != null
              ? 'Edit entry'
              : 'Enter transaction',
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (person) field(first, 'Name'),
            if (!person && target == null)
              DropdownButtonFormField<String>(
                initialValue: 'sale',
                items: const [
                  DropdownMenuItem(value: 'sale', child: Text('Credit sale')),
                  DropdownMenuItem(
                    value: 'purchase',
                    child: Text('Credit purchase'),
                  ),
                  DropdownMenuItem(
                    value: 'received',
                    child: Text('Payment received'),
                  ),
                  DropdownMenuItem(value: 'paid', child: Text('Payment sent')),
                ],
                onChanged: (v) => kind = v ?? 'sale',
              ),
            field(second, person ? 'Distinct nickname' : 'Amount in rupees'),
            if (!person && target == null) ...[
              DropdownButtonFormField<String>(
                initialValue: date,
                decoration: const InputDecoration(labelText: 'Date'),
                items: [
                  DropdownMenuItem(value: date, child: const Text('Today')),
                  DropdownMenuItem(
                    value: businessDay(DateTime.now(), yesterday: true),
                    child: const Text('Yesterday'),
                  ),
                ],
                onChanged: (value) => date = value ?? date,
              ),
            ],
            if (!person) field(note, 'Note (optional)'),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(
              dialog,
              person
                  ? {'name': first.text, 'alias': second.text}
                  : {
                      'person': selected,
                      'kind': kind,
                      'amount': second.text,
                      if (target == null) 'date': date,
                      'note': note.text,
                      if (target != null) 'target': target['id'],
                    },
            ),
            child: const Text('Review'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(
              dialog,
              person
                  ? {'name': first.text, 'alias': second.text, 'queue': true}
                  : {
                      'person': selected,
                      'kind': kind,
                      'amount': second.text,
                      if (target != null) 'target': target['id'],
                      if (target == null) 'date': date,
                      'note': note.text,
                      'queue': true,
                    },
            ),
            child: const Text('Review later'),
          ),
        ],
      ),
    );
    if (value != null) {
      await run(() async {
        if (!person && !validRupees((value['amount'] as String).trim())) {
          status = 'Enter an amount between ₹0.01 and ₹99,999.99.';
          return;
        }
        if (value.remove('queue') == true) {
          await enqueue({'payload': value});
          return;
        }
        try {
          await apply(await api.call('/manual-preview', body: value));
        } on ApiError {
          rethrow;
        } catch (_) {
          offline = true;
          await enqueue({'payload': value});
        }
      });
    }
    first.dispose();
    second.dispose();
    note.dispose();
  }

  Widget auth() => ListView(
    padding: const EdgeInsets.all(24),
    children: [
      Text(
        registering ? 'Create a shop' : 'Sign in',
        style: Theme.of(context).textTheme.headlineMedium,
      ),
      if (registering) field(_shop, 'Shop name'),
      field(_email, 'Email'),
      field(_password, 'Password', secret: true),
      const SizedBox(height: 16),
      button(registering ? 'Create shop' : 'Sign in', () async {
        profile = await api.login(
          email: _email.text,
          password: _password.text,
          title: registering ? _shop.text : null,
        );
        _password.clear();
        await refresh();
      }),
      TextButton(
        onPressed: busy
            ? null
            : () => setState(() => registering = !registering),
        child: Text(registering ? 'Back to sign in' : 'Create a shop'),
      ),
      if (registering)
        const Text(
          'Your shop stores accounts, entries and optional phone numbers. Voice clips go to the configured transcription provider. You can export or delete your ledger.',
        ),
      if (status.isNotEmpty) Text(status),
    ],
  );

  Widget home() => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      if (offline)
        Text("Cached balances · as of ${overview?['asOf'] ?? 'last sync'}"),
      if (queue.isNotEmpty)
        TextButton(
          onPressed: () => setState(() => tab = 'Voice'),
          child: Text('${queue.length} waiting for review'),
        ),
      Text(
        'You will receive  ${rupees(overview?['receivablePaise'])}',
        style: Theme.of(context).textTheme.titleLarge,
      ),
      Text(
        'You will pay  ${rupees(overview?['payablePaise'])}',
        style: Theme.of(context).textTheme.titleLarge,
      ),
      const Divider(),
      const Text('Today'),
      for (final entry in (overview?['todayPaise'] as Map? ?? {}).entries)
        ListTile(
          title: Text(
            {
                  'sale': 'Credit sales',
                  'received': 'Collected',
                  'purchase': 'Credit purchases',
                  'paid': 'Paid out',
                }[entry.key] ??
                '${entry.key}',
          ),
          trailing: Text(rupees(entry.value)),
        ),
      const Divider(),
      const Text('Who to follow up with'),
      for (final row in overview?['topDebtors'] as List? ?? [])
        ListTile(
          title: Text(row['alias'] as String),
          subtitle: Text('${rupees(row['paise'])} · ${row['ageDays']} days'),
          trailing: TextButton(
            onPressed: busy
                ? null
                : () => run(
                    () => api
                        .call('/people/${row['personId']}/reminders', body: {})
                        .then(apply),
                  ),
            child: const Text('Remind'),
          ),
        ),
      const Divider(),
      const Text('Age of open balances'),
      for (final row in (overview?['aging'] as Map? ?? {}).entries)
        ListTile(
          title: Text('${row.key} days'),
          trailing: Text(rupees(row.value)),
        ),
    ],
  );

  Widget accounts() => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      OutlinedButton(
        onPressed: busy ? null : () => entryForm(person: true),
        child: const Text('Add account'),
      ),
      OutlinedButton(
        onPressed: busy
            ? null
            : () async {
                await Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => ImportPage(api: api, people: people),
                  ),
                );
                if (mounted) await run(refresh);
              },
        child: const Text('Import from photo'),
      ),
      TextField(
        controller: _accountSearch,
        decoration: const InputDecoration(labelText: 'Find account'),
        onChanged: (_) => setState(() {}),
      ),
      if (people.isEmpty)
        const Text('No accounts yet. Add your first account.'),
      for (final p in people.where(
        (p) => '${p['name']} ${p['alias']}'.toLowerCase().contains(
          _accountSearch.text.trim().toLowerCase(),
        ),
      ))
        ListTile(
          title: Text(p['alias'] as String),
          selected: selected == p['id'],
          onTap: busy
              ? null
              : () => run(() => openStatement(p['id'] as String)),
        ),
      if (statement != null) ...[
        OutlinedButton(
          onPressed: busy ? null : editAccount,
          child: const Text('Edit name and contact'),
        ),
        const Divider(),
        Text(
          statement!['person']['alias'] as String,
          style: Theme.of(context).textTheme.titleLarge,
        ),
        Text(
          'Receive ${rupees(statement!['receivablePaise'])} · Pay ${rupees(statement!['payablePaise'])}',
        ),
        OutlinedButton(
          onPressed: busy ? null : () => entryForm(),
          child: const Text('Enter transaction'),
        ),
        TextButton(
          onPressed: busy || offline || draft != null
              ? null
              : () => run(
                  () => send(
                    text: "${statement!['person']['alias']} ka balance kyun",
                  ),
                ),
          child: const Text('Why this balance?'),
        ),
        TextButton(
          onPressed: busy || draft != null
              ? null
              : () => run(() => prepareReminder(selected!)),
          child: const Text('Remind'),
        ),
        for (final e in (statement!['entries'] as List).reversed)
          ListTile(
            title: Text('${e['kind']} · ${rupees(e['amount'])}'),
            subtitle: Text(
              [
                e['date'],
                if ((e['note'] as String?)?.isNotEmpty == true) e['note'],
              ].join(' · '),
            ),
            trailing: TextButton(
              onPressed: busy ? null : () => entryForm(target: e as Json),
              child: const Text('Edit entry'),
            ),
          ),
      ],
    ],
  );

  Future<void> editAccount() async {
    final person = statement!['person'] as Json;
    final name = TextEditingController(text: person['name'] as String);
    final alias = TextEditingController(text: person['alias'] as String);
    final phone = TextEditingController(text: person['phone'] as String? ?? '');
    final value = await showDialog<Json>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: const Text('Edit account'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            field(name, 'Name'),
            field(alias, 'Distinct nickname'),
            field(phone, 'Phone (optional, +91)'),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialog, {
              'name': name.text,
              'alias': alias.text,
              'phone': phone.text.trim(),
              'version': person['version'],
            }),
            child: const Text('Save details'),
          ),
        ],
      ),
    );
    if (value != null) {
      await run(() async {
        await api.call('/people/${person['id']}/profile', body: value);
        await refresh();
      });
    }
    name.dispose();
    alias.dispose();
    phone.dispose();
  }

  Widget voice() => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      const Text(
        'Speak in Hindi or Hinglish. Short clips go to the speech service.',
      ),
      if (activeQueued == null && !offline)
        button(recording ? 'Stop recording' : 'Record a command', capture),
      if (offline)
        const Text('Voice needs internet. You can queue an entry for review.'),
      if (recording)
        LinearProgressIndicator(
          value: level,
          semanticsLabel: 'Microphone level',
        ),
      if (transcript.isNotEmpty) Text('Heard: $transcript'),
      if (retryClip != null && retryTurn != null)
        Wrap(
          spacing: 8,
          children: [
            button(
              'Retry recording',
              () => send(audio: retryClip, retryBody: retryTurn),
            ),
            TextButton(
              onPressed: () => setState(() {
                retryClip = null;
                retryTurn = null;
              }),
              child: const Text('Discard recording'),
            ),
          ],
        ),
      field(_command, 'Type a command'),
      Wrap(
        spacing: 8,
        children: [
          button('Review command', () async {
            if (activeQueued != null) {
              status = 'Save or cancel the waiting entry first.';
              return;
            }
            final text = _command.text.trim();
            if (text.isNotEmpty) {
              await send(text: text);
              _command.clear();
            }
          }),
          button('Queue offline', remember),
        ],
      ),
      if (pendingSave != null) button('Check save status', checkSave),
      if (draft != null) ...[
        const Divider(),
        Text(
          draft!['say'] as String,
          style: Theme.of(context).textTheme.titleLarge,
        ),
        if (draft!['balanceAfter'] is Map)
          Text(
            "After saving · Receive ${rupees(draft!['balanceAfter']['receivablePaise'])} · Pay ${rupees(draft!['balanceAfter']['payablePaise'])}",
          ),
        if (draft!['choices'] is List && activeQueued == null)
          Wrap(
            spacing: 8,
            children: [
              for (final alias in draft!['choices'] as List)
                button(alias as String, () => send(text: alias)),
            ],
          ),
        Wrap(
          spacing: 8,
          children: [
            if (draft!['kind'] == 'preview') button('Confirm', confirm),
            button('Repeat', () async => announce(draft!['say'] as String)),
            button('Cancel', () async {
              await api.call(
                '/drafts/${draft!['draftId']}/cancel',
                body: {'version': draft!['version']},
              );
              draft = null;
              activeQueued = null;
            }),
          ],
        ),
      ],
      if (prepared != null) ...[
        const Divider(),
        Text(prepared!['text'] as String),
        button(
          'Copy message',
          () => Clipboard.setData(
            ClipboardData(text: prepared!['text'] as String),
          ),
        ),
        if (prepared!['phone'] != null) ...[
          button('Open WhatsApp', () async {
            await launchUrl(
              Uri.https(
                'wa.me',
                '/${(prepared!['phone'] as String).substring(1)}',
                {'text': prepared!['text'] as String},
              ),
              mode: LaunchMode.externalApplication,
            );
          }),
          button('Open SMS', () async {
            await launchUrl(
              Uri(
                scheme: 'sms',
                path: prepared!['phone'] as String,
                queryParameters: {'body': prepared!['text'] as String},
              ),
            );
          }),
        ],
      ],
      if (queue.isNotEmpty) const Text('Waiting for review'),
      for (final item in queue)
        ListTile(
          title: Text(
            item['text'] as String? ??
                (item['payload']['name'] as String? ??
                    'Transaction · ₹${item['payload']['amount']}'),
          ),
          subtitle: const Text('Not saved yet'),
          trailing: TextButton(
            onPressed: busy || draft != null
                ? null
                : () => run(() async {
                    activeQueued = item['id'] as String;
                    try {
                      if (item['payload'] != null) {
                        await apply(
                          await api.call(
                            '/manual-preview',
                            body: item['payload'] as Json,
                          ),
                        );
                      } else {
                        await send(text: item['text'] as String);
                        if (draft == null) activeQueued = null;
                      }
                    } catch (_) {
                      activeQueued = null;
                      rethrow;
                    }
                  }),
            child: const Text('Review'),
          ),
        ),
    ],
  );

  Widget settings() => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      SwitchListTile(
        title: const Text('Quiet mode'),
        value: quiet,
        onChanged: (v) => setState(() => quiet = v),
      ),
      SwitchListTile(
        title: const Text('Lock after one minute away'),
        value: lockEnabled,
        onChanged: busy
            ? null
            : (v) => run(() async {
                if (v &&
                    !await LocalAuthentication().authenticate(
                      localizedReason: 'Enable the Voice Khata lock',
                    )) {
                  return;
                }
                await storage.write(key: 'app_lock', value: v.toString());
                lockEnabled = v;
              }),
      ),
      button('List sessions', () async {
        sessions = (await api.call('/sessions'))['sessions'] as List;
      }),
      button('Sign out everywhere', () async {
        await api.call('/sessions/revoke-all', body: {});
        await clearShop();
      }),
      if (profile?['demo'] != true) ...[
        if (profile?['verified'] != true)
          const Text('Verify your email to enable password recovery.'),
        OutlinedButton(
          onPressed: busy ? null : () => accountLifecycle('Change password'),
          child: const Text('Change password'),
        ),
        OutlinedButton(
          onPressed: busy ? null : () => accountLifecycle('Change email'),
          child: const Text('Change email'),
        ),
        OutlinedButton(
          onPressed: busy ? null : () => accountLifecycle('Delete shop'),
          child: const Text('Delete shop'),
        ),
      ],
      for (final session in sessions)
        ListTile(
          title: Text(session['label'] as String),
          subtitle: Text(session['type'] as String),
          trailing: TextButton(
            onPressed: busy
                ? null
                : () => run(() async {
                    await api.call(
                      '/sessions/${session['id']}',
                      method: 'DELETE',
                    );
                    sessions =
                        (await api.call('/sessions'))['sessions'] as List;
                  }),
            child: const Text('Revoke'),
          ),
        ),
      button('Copy JSON export', () async {
        await Clipboard.setData(
          ClipboardData(
            text: jsonEncode(await api.call('/export?format=json')),
          ),
        );
        status = 'Ledger copied.';
      }),
      button('Sign out', signOut),
    ],
  );

  Future<void> signOut() async {
    if (queue.isNotEmpty) {
      final accepted = await showDialog<bool>(
        context: context,
        builder: (dialog) => AlertDialog(
          title: const Text('Sign out and discard waiting entries?'),
          content: Text('${queue.length} entries are only on this phone.'),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialog, false),
              child: const Text('Keep entries'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(dialog, true),
              child: const Text('Sign out'),
            ),
          ],
        ),
      );
      if (accepted != true) return;
    }
    await api.logout();
    await clearShop();
  }

  Future<void> prepareReminder(String id) async {
    if (!offline) {
      await apply(await api.call('/people/$id/reminders', body: {}));
      return;
    }
    final snapshot = statement;
    if (snapshot == null ||
        snapshot['person']['id'] != id ||
        (snapshot['receivablePaise'] as num) <= 0) {
      status = 'Open a cached account with a balance first.';
      return;
    }
    final p = snapshot['person'];
    final message =
        "Namaste ${p['name']} ji, the last synced balance for ${profile?['title']} was ${rupees(snapshot['receivablePaise'])} as of ${snapshot['asOf'] ?? 'the last sync'}. Please check and pay when convenient.";
    if (!mounted) return;
    final accept = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: const Text('Review cached reminder'),
        content: Text(message),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialog, true),
            child: const Text('Prepare message'),
          ),
        ],
      ),
    );
    if (accept == true) {
      prepared = {'text': message, 'phone': p['phone']};
      tab = 'Voice';
    }
  }

  Widget reminders() => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      const Text('Collections'),
      if ((overview?['topDebtors'] as List? ?? []).isEmpty)
        const Text('No open customer balances.'),
      for (final row in overview?['topDebtors'] as List? ?? [])
        ListTile(
          title: Text(row['alias'] as String),
          subtitle: Text(
            "${rupees(row['paise'])} · ${row['ageDays']} days${row['lastReminderDate'] == null ? '' : ' · Last prepared ${row['lastReminderDate'].toString().substring(0, 10)}'}",
          ),
          trailing: TextButton(
            onPressed: busy || draft != null
                ? null
                : () => run(() => prepareReminder(row['personId'] as String)),
            child: const Text('Remind'),
          ),
        ),
    ],
  );

  Future<void> accountLifecycle(String action) async {
    final password = TextEditingController(), value = TextEditingController();
    final deleting = action == 'Delete shop';
    final newEmail = action == 'Change email';
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: Text(action),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (deleting)
              const Text(
                'This permanently deletes the shop ledger and revokes all sessions.',
              ),
            field(password, 'Current password', secret: true),
            field(
              value,
              deleting
                  ? 'Type the shop name'
                  : newEmail
                  ? 'New email'
                  : 'New password',
              secret: !deleting && !newEmail,
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialog, true),
            child: Text(action),
          ),
        ],
      ),
    );
    final payload = {
      'password': password.text,
      (deleting
              ? 'title'
              : newEmail
              ? 'email'
              : 'newPassword'):
          value.text,
    };
    if (confirmed == true) {
      await run(() async {
        await api.call(
          deleting ? '/account/delete' : '/account/change',
          body: payload,
        );
        await clearShop();
        status = deleting ? 'Shop deleted.' : 'Account updated. Sign in again.';
      });
    }
    password.dispose();
    value.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (obscured) return const Scaffold(body: SizedBox.expand());
    return Scaffold(
      appBar: AppBar(
        title: Text(profile?['title'] as String? ?? 'Voice Khata'),
        actions: [
          if (profile != null && !locked)
            IconButton(
              onPressed: busy ? null : () => run(refresh),
              icon: const Icon(Icons.refresh),
              tooltip: 'Refresh',
            ),
        ],
      ),
      body: SafeArea(
        child: booting
            ? const Center(child: CircularProgressIndicator())
            : locked
            ? Center(
                child: button('Unlock', () async {
                  if (await LocalAuthentication().authenticate(
                    localizedReason: 'Unlock your shop',
                  )) {
                    locked = false;
                    await refresh();
                  }
                }),
              )
            : profile == null
            ? auth()
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  if (busy) const LinearProgressIndicator(),
                  if (status.isNotEmpty)
                    Semantics(liveRegion: true, child: Text(status)),
                  const SizedBox(height: 12),
                  switch (tab) {
                    'Accounts' => accounts(),
                    'Voice' => voice(),
                    'Reminders' => reminders(),
                    'Settings' => settings(),
                    _ => home(),
                  },
                ],
              ),
      ),
      bottomNavigationBar: profile == null || locked
          ? null
          : NavigationBar(
              selectedIndex: [
                'Home',
                'Accounts',
                'Reminders',
                'Settings',
              ].indexOf(tab == 'Voice' ? 'Home' : tab),
              onDestinationSelected: (index) => setState(
                () =>
                    tab = ['Home', 'Accounts', 'Reminders', 'Settings'][index],
              ),
              destinations: const [
                NavigationDestination(
                  icon: Icon(Icons.home_outlined),
                  label: 'Home',
                ),
                NavigationDestination(
                  icon: Icon(Icons.people_outline),
                  label: 'Accounts',
                ),
                NavigationDestination(
                  icon: Icon(Icons.notifications_outlined),
                  label: 'Reminders',
                ),
                NavigationDestination(
                  icon: Icon(Icons.settings_outlined),
                  label: 'Settings',
                ),
              ],
            ),
      floatingActionButton:
          profile != null && !locked && (tab == 'Home' || tab == 'Accounts')
          ? FloatingActionButton.extended(
              onPressed: () => setState(() => tab = 'Voice'),
              icon: const Icon(Icons.mic_none),
              label: const Text('Voice'),
            )
          : null,
    );
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    recordingLimit?.cancel();
    unawaited(audioStream?.cancel());
    for (final controller in [
      _email,
      _password,
      _shop,
      _command,
      _accountSearch,
    ]) {
      controller.dispose();
    }
    unawaited(_recorder.dispose());
    unawaited(_tts.stop());
    super.dispose();
  }
}
