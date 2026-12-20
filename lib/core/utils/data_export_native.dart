import 'dart:io';
import 'package:path_provider/path_provider.dart';

Future<String> savePersonalDataExport(String json) async {
  final directory = await getApplicationDocumentsDirectory();
  final timestamp = DateTime.now().toUtc().toIso8601String().replaceAll(':', '-');
  final file = File('${directory.path}/mon-artisan-export-$timestamp.json');
  await file.writeAsString(json, flush: true);
  return file.path;
}
