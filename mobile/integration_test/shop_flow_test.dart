import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:voice_khata/khata_api.dart';
import 'package:voice_khata/khata_app.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  testWidgets('Two queued commands create two receipts only after review', (
    tester,
  ) async {
    final api = KhataApi();
    await api.forget();
    await tester.pumpWidget(KhataApp(api: api));
    await tester.pumpAndSettle();
    Future<void> visible(Finder finder) async {
      for (
        var attempt = 0;
        attempt < 60 && finder.evaluate().isEmpty;
        attempt++
      ) {
        await tester.pump(const Duration(milliseconds: 100));
        await Future<void>.delayed(const Duration(milliseconds: 100));
      }
      expect(finder, findsWidgets);
    }

    Future<void> tap(String text) async {
      final found = find.text(text).last;
      await visible(found);
      await tester.ensureVisible(found);
      await tester.tap(found);
      await tester.pumpAndSettle();
    }

    await tap('Create a shop');
    await tester.enterText(find.byType(TextField).at(0), 'Integration shop');
    await tester.enterText(
      find.byType(TextField).at(1),
      '${requestKey()}@example.test',
    );
    await tester.enterText(
      find.byType(TextField).at(2),
      'integration-only-password',
    );
    await tap('Create shop');
    await visible(find.widgetWithText(AppBar, 'Integration shop'));
    await tap('Voice');
    Future<void> submit(String command) async {
      await tester.enterText(find.byType(TextField).last, command);
      await tap('Review command');
    }

    for (final alias in ['Auto', 'Dairy']) {
      await submit('Naya Raju $alias');
      await tap('Confirm');
    }
    await submit('Raju ko 50 udhaar diya');
    await visible(find.text('Raju Auto'));
    expect(find.text('Confirm'), findsNothing);
    await tap('Raju Auto');
    await tap('Confirm');
    final profile = await api.call('/session');
    final people = profile['people'] as List;
    final auto = people.firstWhere((p) => p['alias'] == 'Raju Auto')['id'];
    final dairy = people.firstWhere((p) => p['alias'] == 'Raju Dairy')['id'];
    Future<Json> ledger(String id) => api.call('/people/$id/statement');
    expect((await ledger(auto))['receivablePaise'], 5000);
    expect((await ledger(dairy))['receivablePaise'], 0);
    for (final command in [
      'Raju Auto ne 20 diye',
      'Raju Dairy ko 10 udhaar diya',
    ]) {
      await tester.enterText(find.byType(TextField).last, command);
      await tap('Queue offline');
    }
    expect((await ledger(auto))['receivablePaise'], 5000);
    expect((await ledger(dairy))['receivablePaise'], 0);
    for (var i = 0; i < 2; i++) {
      final review = find.widgetWithText(TextButton, 'Review').first;
      await tester.ensureVisible(review);
      await tester.tap(review);
      await tester.pumpAndSettle();
      await tap('Confirm');
    }
    expect((await ledger(auto))['receivablePaise'], 3000);
    expect((await ledger(dairy))['receivablePaise'], 1000);
    expect(find.text('Waiting for review'), findsNothing);
  });
}
