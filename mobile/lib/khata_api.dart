import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';

typedef Json = Map<String, dynamic>;
String requestKey() {
  final random = Random.secure();
  return List.generate(
    24,
    (_) => random.nextInt(256).toRadixString(16).padLeft(2, '0'),
  ).join();
}

class ApiError implements Exception {
  ApiError(this.message, this.status, this.code);
  final String message;
  final int status;
  final String? code;
  @override
  String toString() => message;
}

class KhataApi {
  KhataApi({http.Client? transport}) : _transport = transport ?? http.Client();
  static const base = String.fromEnvironment(
    'API_URL',
    defaultValue: 'http://10.0.2.2:4173',
  );
  final http.Client _transport;
  final _storage = const FlutterSecureStorage();
  String? _access;
  String? _refresh;
  Future<void>? _rotation;

  Uri _url(String path) {
    final uri = Uri.parse('$base/api/v1$path');
    if (kReleaseMode && uri.scheme != 'https') {
      throw StateError('A release build requires an HTTPS API_URL.');
    }
    return uri;
  }

  Future<void> restore() async {
    final stored = await _storage.read(key: 'session');
    if (stored == null) return;
    final pair = jsonDecode(stored) as Json;
    _access = pair['accessToken'] as String?;
    _refresh = pair['refreshToken'] as String?;
  }

  Future<void> _store(Json response) async {
    _access = response['accessToken'] as String;
    _refresh = response['refreshToken'] as String;
    await _storage.write(
      key: 'session',
      value: jsonEncode({'accessToken': _access, 'refreshToken': _refresh}),
    );
  }

  Future<void> forget() async {
    _access = null;
    _refresh = null;
    await _storage.delete(key: 'session');
  }

  bool get signedIn => _access != null;

  Future<Json> _request(
    String path, {
    Json? body,
    String? key,
    Uint8List? audio,
    Uint8List? photo,
    bool authenticate = true,
    String? method,
  }) async {
    final uri = _url(path);
    final headers = {
      'X-Client': 'mobile',
      'X-App-Version': '1.0.0+1',
      'X-Device': 'Android',
      if (authenticate && _access != null) 'Authorization': 'Bearer $_access',
      'Idempotency-Key': ?key,
    };
    final http.BaseRequest request;
    if (audio != null) {
      final upload = http.MultipartRequest('POST', uri);
      for (final entry in body!.entries) {
        if (entry.value != null) {
          upload.fields[entry.key] = entry.value.toString();
        }
      }
      upload.files.add(
        http.MultipartFile.fromBytes(
          'audio',
          audio,
          filename: 'command.wav',
          contentType: MediaType('audio', 'wav'),
        ),
      );
      request = upload;
    } else if (photo != null) {
      request = http.Request('POST', uri)
        ..headers['Content-Type'] = 'application/octet-stream'
        ..bodyBytes = photo;
    } else {
      final json = http.Request(method ?? (body == null ? 'GET' : 'POST'), uri);
      if (body != null) {
        json.headers['Content-Type'] = 'application/json';
        json.body = jsonEncode(body);
      }
      request = json;
    }
    request.headers.addAll(headers);
    final reply = await _transport
        .send(request)
        .then(http.Response.fromStream)
        .timeout(
          Duration(
            seconds: photo != null
                ? 22
                : audio != null
                ? 12
                : 15,
          ),
        );
    final data = jsonDecode(utf8.decode(reply.bodyBytes)) as Json;
    if (reply.statusCode >= 400) {
      throw ApiError(
        data['message'] as String? ?? 'Request failed.',
        reply.statusCode,
        data['code'] as String?,
      );
    }
    return data;
  }

  Future<void> _renew() async {
    final old = _refresh;
    if (old == null) return;
    try {
      await _store(
        await _request(
          '/auth/refresh',
          body: {'refreshToken': old},
          authenticate: false,
        ),
      );
    } on ApiError catch (error) {
      if (error.status == 401) await forget();
      rethrow;
    }
  }

  Future<Json> call(
    String path, {
    Json? body,
    String? key,
    Uint8List? audio,
    Uint8List? photo,
    String? method,
  }) async {
    final observed = _access;
    Future<Json> send() => _request(
      path,
      body: body,
      key: key,
      audio: audio,
      photo: photo,
      method: method,
    );
    try {
      return await send();
    } on ApiError catch (error) {
      if (error.code != 'token_expired' || _refresh == null) rethrow;
      if (_access == observed) {
        final renewal = _rotation ??= _renew();
        try {
          await renewal;
        } finally {
          if (identical(_rotation, renewal)) _rotation = null;
        }
      }
      return send();
    }
  }

  Future<Json> login({
    required String email,
    required String password,
    String? title,
  }) async {
    final result = await _request(
      title == null ? '/auth/login' : '/auth/register',
      body: {'email': email, 'password': password, 'title': ?title},
      authenticate: false,
    );
    await _store(result);
    return result;
  }

  Future<void> logout() async {
    await _request(
      '/auth/logout',
      body: {'refreshToken': _refresh},
      authenticate: false,
    );
    await forget();
  }
}
