// The QR code and the phone dock point here. Send each visitor to the
// right place. Android: the APK, straight from us, counted per download
// (server routes/appDownload.ts) until the app is on Google Play.
// Update IOS_URL when the app is live on the App Store.
const APK_URL = 'https://api.parttime.afrizonemart.com/download/android';
const IOS_URL = ''; // e.g. 'https://apps.apple.com/app/id0000000000'
const WEB_SIGNUP = 'https://portal.parttime.afrizonemart.com/register/INDIVIDUAL';

(() => {
  const ua = navigator.userAgent || '';
  const iOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const from = new URLSearchParams(location.search).get('from') === 'dock' ? 'dock' : 'qr';
  const btn = document.getElementById('apk');
  if (btn) btn.href = APK_URL + '?src=' + from;
  if (/Android/i.test(ua)) {
    // A download doesn't leave the page, so the install steps stay on screen.
    const msg = document.getElementById('msg');
    if (msg) msg.textContent = 'Your download is starting. If nothing happens, tap the button.';
    location.href = APK_URL + '?src=' + from;
  } else if (iOS) location.replace(IOS_URL || WEB_SIGNUP);
  else location.replace('/#get');
})();
