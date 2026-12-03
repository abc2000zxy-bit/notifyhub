import fs from 'fs';
import path from 'path';

const pkgPath = path.join('com', 'notifyhub', 'app');
const javaDir = path.join('android', 'app', 'src', 'main', 'java', pkgPath);

// Start clean so no stale or duplicate copies end up in the build.
fs.rmSync(javaDir, { recursive: true, force: true });
fs.mkdirSync(javaDir, { recursive: true });

// Copy only top-level .java files from native/ (ignore folders and other files).
const javaFiles = fs.readdirSync('native').filter((f) => f.endsWith('.java'));
const seen = new Set();
for (const f of javaFiles) {
  const className = f.replace(/\.java$/, '');
  if (seen.has(className)) {
    throw new Error(`Duplicate Java file for class ${className}`);
  }
  seen.add(className);
  fs.copyFileSync(path.join('native', f), path.join(javaDir, f));
  console.log('copied', f);
}

// Register the notification listener service in the manifest.
const manifestPath = path.join('android', 'app', 'src', 'main', 'AndroidManifest.xml');
let m = fs.readFileSync(manifestPath, 'utf8');
if (!m.includes('NotifListenerService')) {
  const service = `
        <service
            android:name=".NotifListenerService"
            android:exported="true"
            android:label="NotifyHub"
            android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE">
            <intent-filter>
                <action android:name="android.service.notification.NotificationListenerService" />
            </intent-filter>
        </service>
    `;
  m = m.replace('</application>', service + '</application>');
  fs.writeFileSync(manifestPath, m);
  console.log('manifest patched');
}
