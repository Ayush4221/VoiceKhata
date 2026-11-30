import 'package:flutter_test/flutter_test.dart';
import 'package:voice_khata/khata_api.dart';

void main() {
  test('Confirmation keys have 192 bits of entropy and unique encodings', () {
    final keys = List.generate(250, (_) => requestKey());
    expect(keys.toSet(), hasLength(250));
    expect(
      keys.every((key) => RegExp(r'^[0-9a-f]{48}$').hasMatch(key)),
      isTrue,
    );
  });
}
