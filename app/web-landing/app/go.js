// The QR code and the phone dock point here. Send each visitor to the
// right store. Update IOS_URL when the app is live on the App Store.
const ANDROID_URL = 'https://play.google.com/store/apps/details?id=work.afrizone.parttime';
const IOS_URL = ''; // e.g. 'https://apps.apple.com/app/id0000000000'
const WEB_SIGNUP = 'https://portal.parttime.afrizonemart.com/register/INDIVIDUAL';

(() => {
  const ua = navigator.userAgent || '';
  const iOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (/Android/i.test(ua)) location.replace(ANDROID_URL);
  else if (iOS) location.replace(IOS_URL || WEB_SIGNUP);
  else location.replace('/#get');
})();
