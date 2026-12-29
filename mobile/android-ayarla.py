"""Capacitor'ın ürettiği Android projesinde yatay ekran ve yedekleme ayarını yapar."""
p='android/app/src/main/AndroidManifest.xml'
s=open(p,encoding='utf-8').read()
assert 'android:allowBackup="true"' in s and '<activity' in s
s=s.replace('android:allowBackup="true"','android:allowBackup="false"')
s=s.replace('<activity','<activity\n            android:screenOrientation="sensorLandscape"',1)
open(p,'w',encoding='utf-8').write(s)
