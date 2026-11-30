import 'package:flutter/material.dart';

import 'khata_api.dart';
import 'khata_app.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(KhataApp(api: KhataApi()));
}
