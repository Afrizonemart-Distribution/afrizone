import { Link } from 'react-router-dom'
import Shell from './Shell'
import { useAuth } from '../lib/auth'
import { ANDROID_APK, AppQr } from '../components/AppDownload'

/**
 * Where a signed-in Partimer lands. Store and courier dashboards went with
 * those account types (2026-12-02).
 */

/* ─────────────────────────── Individual ─────────────────────────── */

/**
 * Individuals are pointed at the mobile app rather than given a web dashboard.
 *
 * The worker experience already exists, is finished, and is built around things
 * a phone does well — clocking in on site, photographing evidence, getting a
 * push when a task is approved. Rebuilding it here would be the same product
 * twice, and the second one would always be behind.
 */
export function IndividualLanding() {
  const { user } = useAuth()
  return (
    <Shell>
      <p className="eyebrow">Individual</p>
      <h1 className="pt">Your work lives in the app</h1>
      <p className="lede">
        {user ? `You are signed in, ${user.name.split(' ')[0]}. ` : ''}
        Finding tasks, clocking in on site, submitting proof of work and tracking what you have
        earned all happen in the AfriZone PartTime app. There is nothing here you need.
      </p>

      <div className="card form-narrow" style={{ marginLeft: 0 }}>
        <h2 className="sectitle" style={{ marginTop: 0 }}>Get the app</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          Install it on your Android phone and sign in with the details you used here.
        </p>
        {/* Side by side rather than stacked: the realistic way this reaches a
            Partimer is somebody else's screen held up to them, or a flyer on a
            counter - the code has to sit next to the button, not below a
            scroll. Wraps to stacked on its own at form-narrow's 430px width. */}
        <div className="app-get" style={{ marginTop: 16 }}>
          <AppQr />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9, flex: 1, minWidth: 180 }}>
            <a
              className="btn"
              href={ANDROID_APK}
              style={{ display: 'grid', placeItems: 'center', textDecoration: 'none' }}
            >
              Download for Android
            </a>
            {!user && (
              <Link className="btn ghost" to="/register/INDIVIDUAL" style={{ display: 'grid', placeItems: 'center', textDecoration: 'none' }}>
                Create an account here first
              </Link>
            )}
            <span className="muted" style={{ fontSize: 12.5 }}>Or scan the code</span>
          </div>
        </div>
        {/* Said before they tap it, not after. Android interrupts a sideload
            with a security prompt, and somebody who was not expecting it reads
            it as the download having gone wrong. */}
        <div className="note" style={{ margin: '16px 0 0' }}>
          <b>Installing it</b>
          <br />
          The app is not on Google Play yet, so your phone will ask whether to allow an install from
          your browser. That prompt is expected — allow it once and the install continues.
        </div>
      </div>
    </Shell>
  )
}
