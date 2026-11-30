import 'dart:typed_data';

import 'package:intl/intl.dart';

final _rupeeFormat = NumberFormat.currency(
  locale: 'en_IN',
  symbol: '₹',
  decimalDigits: 2,
);
String formatPaise(Object? paise) =>
    _rupeeFormat.format((paise as num? ?? 0) / 100);
String businessDay(DateTime now, {bool yesterday = false}) {
  final india = now
      .toUtc()
      .add(const Duration(hours: 5, minutes: 30))
      .subtract(Duration(days: yesterday ? 1 : 0));
  return india.toIso8601String().substring(0, 10);
}

bool validRupees(String value) =>
    RegExp(r'^\d{1,5}(\.\d{1,2})?$').hasMatch(value) &&
    (double.tryParse(value) ?? 0) > 0;

Uint8List monoWav(Uint8List samples) {
  final header = ByteData(44);
  void tag(int at, String value) {
    for (var i = 0; i < value.length; i++) {
      header.setUint8(at + i, value.codeUnitAt(i));
    }
  }

  tag(0, 'RIFF');
  header.setUint32(4, 36 + samples.length, Endian.little);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  header.setUint32(16, 16, Endian.little);
  header.setUint16(20, 1, Endian.little);
  header.setUint16(22, 1, Endian.little);
  header.setUint32(24, 16000, Endian.little);
  header.setUint32(28, 32000, Endian.little);
  header.setUint16(32, 2, Endian.little);
  header.setUint16(34, 16, Endian.little);
  tag(36, 'data');
  header.setUint32(40, samples.length, Endian.little);
  return Uint8List.fromList([...header.buffer.asUint8List(), ...samples]);
}
