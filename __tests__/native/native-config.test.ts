/// <reference types="node" />
/**
 * @jest-environment node
 *
 * Guards the native settings of M0 step 7 (PROMPT §1: offline only; §2: background audio on iOS).
 * The merged manifests were checked with Gradle (processReleaseMainManifest): release has no network
 * or shared-storage permission. These tests keep the source manifests from drifting.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '..', '..');
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const removes = (xml: string, permission: string) =>
  new RegExp(
    `<uses-permission[^>]*android\\.permission\\.${permission}"[^>]*tools:node="remove"`,
  ).test(xml);

it('MainActivity keeps a link that arrives while JS is loading', () => {
  const activity = read('android/app/src/main/java/com/abook/MainActivity.kt');
  expect(activity).toMatch(/onNewIntent[^}]*setIntent\(intent\)/);
});

it('MainActivity turns the perf markers on only from the abookPerf extra (App prop perf)', () => {
  const activity = read('android/app/src/main/java/com/abook/MainActivity.kt');
  expect(activity).toMatch(/override fun getLaunchOptions\(\)/);
  expect(activity).toContain('const val PERF_EXTRA = "abookPerf"');
  expect(activity).toContain('const val PERF_PROP = "perf"');
  expect(activity).toContain('getBooleanExtra(PERF_EXTRA, false)');
});

describe('Android manifests', () => {
  const main = read('android/app/src/main/AndroidManifest.xml');
  const release = read('android/app/src/release/AndroidManifest.xml');
  const debug = read('android/app/src/debug/AndroidManifest.xml');

  it('keeps the screen when the system text size changes (M8 step 9)', () => {
    const changes = /android:configChanges="([^"]*)"/.exec(main)?.[1] ?? '';
    expect(changes.split('|')).toEqual(
      expect.arrayContaining(['fontScale', 'uiMode', 'orientation']),
    );
  });

  it('main does not request INTERNET', () => {
    expect(main).not.toMatch(
      /android\.permission\.INTERNET"(?![^>]*tools:node="remove")/,
    );
  });

  it.each(['INTERNET', 'ACCESS_NETWORK_STATE', 'ACCESS_LOCAL_NETWORK'])(
    'release removes %s merged from libraries',
    permission => {
      expect(removes(release, permission)).toBe(true);
    },
  );

  it.each(['READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE'])(
    'main removes %s (files come through the document picker)',
    permission => {
      expect(removes(main, permission)).toBe(true);
    },
  );

  it('main sees the speech engines (Android 11+ hides them otherwise)', () => {
    expect(main).toMatch(
      /<queries>[\s\S]*android\.intent\.action\.TTS_SERVICE[\s\S]*<\/queries>/,
    );
  });

  it.each([
    'FOREGROUND_SERVICE',
    'FOREGROUND_SERVICE_MEDIA_PLAYBACK',
    'POST_NOTIFICATIONS',
    'WAKE_LOCK',
  ])('main requests %s for the playback service', permission => {
    expect(main).toContain(`android.permission.${permission}"`);
  });

  it('declares the playback service, private and told when the app is swiped away', () => {
    const service = main.match(/<service[^>]*PlaybackService"[^>]*>/)?.[0];
    expect(service).toContain('android:exported="false"');
    expect(service).toContain('android:foregroundServiceType="mediaPlayback"');
    expect(service).toContain('android:stopWithTask="false"');
  });

  it('debug keeps INTERNET for Metro', () => {
    expect(debug).toContain('android.permission.INTERNET');
  });
});

it('the Xcode project compiles the iOS voice module', () => {
  const project = read('ios/ABook.xcodeproj/project.pbxproj');
  expect(project).toContain('AbookTts.mm in Sources */,');
  expect(read('ios/ABook/Tts/AbookTts.mm')).toContain(
    'RCT_EXPORT_MODULE(AbookTts)',
  );
});

describe('iOS Info.plist', () => {
  const plist = read('ios/ABook/Info.plist');

  it('enables background audio', () => {
    expect(plist).toMatch(
      /<key>UIBackgroundModes<\/key>\s*<array>\s*<string>audio<\/string>/,
    );
  });
});

describe('the neural voice (M6)', () => {
  it('ships arm64 only in release, every ABI in debug', () => {
    const gradle = read('android/app/build.gradle');
    const release = gradle.slice(gradle.indexOf('        release {'));
    expect(release).toContain('selector().withBuildType("release")');
    expect(release).toContain(
      'jniLibs.excludes.addAll(["lib/armeabi-v7a/**", "lib/x86/**", "lib/x86_64/**"])',
    );
    const debug = gradle.slice(
      gradle.indexOf('        debug {'),
      gradle.indexOf('        release {'),
    );
    expect(debug).not.toContain('abiFilters');
  });

  it('ships the licence notices of the voices, and keeps the models out of git', () => {
    // Shown on the "Licențe" page (M8 step 11), generated from assets/licenses/
    const notices = read('assets/licenses/voices.txt');
    for (const name of [
      'sherpa-onnx',
      'ONNX Runtime',
      'espeak-ng',
      'Kokoro',
      'lessac',
    ]) {
      expect(notices).toContain(name);
    }
    expect(notices).toContain('GNU General Public License v3.0');
    expect(read('.gitignore')).toContain('android/app/src/main/assets/tts/');
  });

  it('prepares a whole book in a specialUse foreground service', () => {
    const manifest = read('android/app/src/main/AndroidManifest.xml');
    expect(manifest).toContain(
      'android.permission.FOREGROUND_SERVICE_SPECIAL_USE"',
    );
    expect(manifest).toMatch(
      /android:name=".tts.neural.PrepareService"[^>]*android:foregroundServiceType="specialUse"/,
    );
    expect(manifest).toContain('android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE');
  });

  const gradle = read('android/app/build.gradle');

  it('ships the models uncompressed, read straight from the APK', () => {
    expect(gradle).toMatch(/noCompress \+= \["onnx", "bin"\]/);
  });

  it('links sherpa-onnx in every build, not only debug', () => {
    expect(gradle).toContain('implementation(files(sherpaOnnx))');
    expect(gradle).not.toContain('debugImplementation(files(sherpaOnnx))');
  });

  it('stops the build without the models, unless asked to build without them', () => {
    expect(gradle).toContain('if (!project.hasProperty("withoutTtsModels"))');
    for (const asset of [
      'tts/piper-lessac-medium/en_US-lessac-medium.onnx',
      'tts/kokoro-v1_0-int8/model.int8.onnx',
      'tts/espeak-ng-data/phontab',
    ]) {
      expect(gradle).toContain(`src/main/assets/${asset}`);
    }
  });

  it('keeps what the sherpa-onnx JNI looks up by name from R8', () => {
    const rules = read('android/app/proguard-rules.pro');
    expect(rules).toContain('-keep class com.k2fsa.sherpa.onnx.** { *; }');
    expect(rules).toContain('-keep class com.abook.tts.neural.SynthCallback');
  });

  it('reads Piper live on its own thread while Kokoro is prepared on another (step 10)', () => {
    const queue = read(
      'android/app/src/main/java/com/abook/tts/neural/SynthQueue.kt',
    );
    expect(queue).toContain('singleThread("abook-neural-live")');
    expect(queue).toContain('singleThread("abook-neural-prepare")');
    expect(queue).toContain(
      'ScheduledThreadPoolExecutor(1) { Thread(it, name) }',
    );
    const host = read(
      'android/app/src/main/java/com/abook/tts/neural/ModelHost.kt',
    );
    expect(host).toContain(
      'synchronized(lockOf(model)) { block(obtain(model)) }',
    );
  });

  it('removes the stale files in files/tts/ once, before espeak-ng-data is copied (M8 step 7)', () => {
    const neural = 'android/app/src/main/java/com/abook/tts/neural';
    const stale = read(`${neural}/StaleTtsFiles.kt`);
    expect(stale).toContain('private const val KEEP = "espeak-ng-data"');
    expect(stale).toContain('.filter { it.name != KEEP }');
    expect(stale).toContain('if (prefs.getBoolean(DONE, false)) return');
    expect(read(`${neural}/EspeakData.kt`)).toMatch(
      /fun folder\(context: Context\): File \{\s*StaleTtsFiles\.remove\(context\)/,
    );
    expect(
      read('android/app/src/main/java/com/abook/MainApplication.kt'),
    ).toContain('StaleTtsFiles.removeInBackground(this)');
  });

  it('gives the generate callback a real invoke (a Kotlin 2 lambda aborts the JNI)', () => {
    const queue = read(
      'android/app/src/main/java/com/abook/tts/neural/SynthQueue.kt',
    );
    expect(queue).toContain(
      'class SynthCallback(private val keepGoing: () -> Boolean) : (FloatArray) -> Int',
    );
    expect(queue).toContain(
      'generateWithCallback(key.text, key.speaker.sid, 1.0f, callback)',
    );
  });
});
