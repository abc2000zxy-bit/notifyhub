import fs from 'fs';
import path from 'path';

const pkgPath = 'com/notifyhub/app';
const javaDir = path.join('android', 'app', 'src', 'main', 'java', pkgPath);
fs.mkdirSync(javaDir, { recursive: true });

for (const f of fs.readdirSync('native')) {
  fs.copyFileSync(path.join('native', f), path.join(javaDir, f));
  console.log('copied', f);
}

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
