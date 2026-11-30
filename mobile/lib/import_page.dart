import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';

import 'khata_api.dart';
import 'ledger_utils.dart';

class ImportPage extends StatefulWidget {
  const ImportPage({super.key, required this.api, required this.people});
  final KhataApi api;
  final List<dynamic> people;
  @override
  State<ImportPage> createState() => _ImportPageState();
}

class _ImportPageState extends State<ImportPage> {
  Json? batch;
  final saved = <String>{};
  bool busy = false;
  String status = '';
  Future<void> run(Future<void> Function() task) async {
    if (busy) return;
    setState(() {
      busy = true;
      status = '';
    });
    try {
      await task();
    } catch (e) {
      status = e is ApiError
          ? e.message
          : 'The server could not be reached. Please retry.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> upload(ImageSource source) async {
    final picture = await ImagePicker().pickImage(
      source: source,
      maxWidth: 1600,
      maxHeight: 1600,
      imageQuality: 88,
    );
    if (picture == null) return;
    final bytes = await picture.readAsBytes();
    if (bytes.length > 4000000) {
      status = 'Choose an image under 4 MB.';
      return;
    }
    batch = await widget.api.call('/imports', photo: bytes);
    saved.clear();
  }

  Future<void> confirmRow(Json row, Json preview, String key) async {
    final id = row['draftId'] as String;
    final current = await widget.api.call('/drafts/$id');
    if (current['receipt'] == null) {
      await widget.api.call(
        '/drafts/$id/confirm',
        body: {'version': preview['version']},
        key: key,
      );
    }
    saved.add(id);
    status = 'Row saved.';
  }

  Future<void> review(Json row) async {
    if (widget.people.isEmpty) {
      status = 'Add the account in Accounts before importing this row.';
      return;
    }
    final choice = await showDialog<Json>(
      context: context,
      builder: (_) => _ReviewRow(row: row, people: widget.people),
    );
    if (choice == null || !mounted) return;
    await run(() async {
      final preview = await widget.api.call(
        '/imports/${batch!['batch']}/review',
        body: {...choice, 'draftId': row['draftId'], 'version': row['version']},
      );
      row['version'] = preview['version'];
      if (!mounted) return;
      final accepted = await showDialog<bool>(
        context: context,
        builder: (dialog) => AlertDialog(
          title: const Text('Save this row?'),
          content: Text(preview['say'] as String),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialog, false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(dialog, true),
              child: const Text('Save row'),
            ),
          ],
        ),
      );
      if (accepted == true) {
        final key = requestKey();
        row['retry'] = preview;
        row['key'] = key;
        await confirmRow(row, preview, key);
        row.remove('retry');
        row.remove('key');
      }
    });
  }

  Future<void> undo() async {
    final accepted = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: const Text('Reverse this import?'),
        content: const Text(
          'The saved rows will be reversed. They will stay visible in history.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialog, true),
            child: const Text('Reverse rows'),
          ),
        ],
      ),
    );
    if (accepted == true) {
      await run(() async {
        final result = await widget.api.call(
          '/imports/${batch!['batch']}/undo',
          body: {'confirmed': true},
        );
        batch = null;
        saved.clear();
        status = result['say'] as String? ?? 'Import reversed.';
      });
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Import paper balances')),
    body: ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text(
          'Your photo goes to the configured AI service for reading. Review each name, amount and direction before saving it as an opening balance.',
        ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          children: [
            OutlinedButton(
              onPressed: busy
                  ? null
                  : () => run(() => upload(ImageSource.gallery)),
              child: const Text('Choose photo'),
            ),
            OutlinedButton(
              onPressed: busy
                  ? null
                  : () => run(() => upload(ImageSource.camera)),
              child: const Text('Take photo'),
            ),
          ],
        ),
        if (busy) const LinearProgressIndicator(),
        if (status.isNotEmpty) Semantics(liveRegion: true, child: Text(status)),
        for (final row in (batch?['rows'] as List? ?? []).cast<Json>())
          ListTile(
            title: Text(row['nameText'] as String? ?? 'Name unclear'),
            subtitle: Text(
              row['amountRupees'] == null
                  ? 'Amount unclear'
                  : '₹${row['amountRupees']}',
            ),
            trailing: saved.contains(row['draftId'])
                ? const Text('Saved')
                : TextButton(
                    onPressed: busy
                        ? null
                        : () => row['retry'] != null
                              ? run(
                                  () => confirmRow(
                                    row,
                                    row['retry'] as Json,
                                    row['key'] as String,
                                  ),
                                )
                              : review(row),
                    child: Text(row['retry'] != null ? 'Check save' : 'Review'),
                  ),
          ),
        if (saved.isNotEmpty)
          OutlinedButton(
            onPressed: busy ? null : undo,
            child: const Text('Reverse this import'),
          ),
      ],
    ),
  );
}

class _ReviewRow extends StatefulWidget {
  const _ReviewRow({required this.row, required this.people});
  final Json row;
  final List<dynamic> people;
  @override
  State<_ReviewRow> createState() => _ReviewRowState();
}

class _ReviewRowState extends State<_ReviewRow> {
  late final amount = TextEditingController(
    text: widget.row['amountRupees'] as String? ?? '',
  );
  late String? party = widget.row['personId'] as String?;
  late String? kind = widget.row['direction'] as String?;
  String? invalid;
  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Review opening balance'),
    content: SingleChildScrollView(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          DropdownButtonFormField<String>(
            initialValue: party,
            isExpanded: true,
            decoration: const InputDecoration(labelText: 'Account'),
            items: [
              for (final person in widget.people)
                DropdownMenuItem(
                  value: person['id'] as String,
                  child: Text(person['alias'] as String),
                ),
            ],
            onChanged: (value) => party = value,
          ),
          DropdownButtonFormField<String>(
            initialValue: kind,
            decoration: const InputDecoration(labelText: 'Direction'),
            items: const [
              DropdownMenuItem(value: 'sale', child: Text('They owe me')),
              DropdownMenuItem(value: 'purchase', child: Text('I owe them')),
            ],
            onChanged: (value) => kind = value,
          ),
          TextField(
            controller: amount,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            decoration: InputDecoration(
              labelText: 'Amount in rupees',
              errorText: invalid,
            ),
          ),
        ],
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Cancel'),
      ),
      FilledButton(
        onPressed: () {
          if (party == null ||
              kind == null ||
              !validRupees(amount.text.trim())) {
            setState(
              () => invalid = 'Check the account, direction and amount.',
            );
            return;
          }
          Navigator.pop(context, {
            'person': party,
            'kind': kind,
            'amount': amount.text.trim(),
          });
        },
        child: const Text('Preview'),
      ),
    ],
  );
  @override
  void dispose() {
    amount.dispose();
    super.dispose();
  }
}
