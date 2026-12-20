import 'data_export_stub.dart'
    if (dart.library.html) 'data_export_web.dart'
    if (dart.library.io) 'data_export_native.dart' as implementation;

Future<String> savePersonalDataExport(String json) {
  return implementation.savePersonalDataExport(json);
}
