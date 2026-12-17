import sys, os, re, html, importlib.util
out = sys.argv[1]; here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("content", os.path.join(here, "content.py")); c = importlib.util.module_from_spec(spec); spec.loader.exec_module(c)
idx = open(os.path.join(out, "index.html"), encoding="utf-8").read()
# Reuse the landing page's icon/shift sprite so the brand mark is identical.
sprite = re.search(r'<svg width="0" height="0".*?</svg>\n', idx, re.S).group(0)

def slugify(s): return re.sub(r'[^a-z0-9]+', '-', re.sub(r'^\d+\.\s*', '', s.lower())).strip('-')

def body(paras):
    h = []
    for p in paras:
        if isinstance(p, tuple):
            h.append("<ul>" + "".join(f"<li>{i}</li>" for i in p[1]) + "</ul>")
        else:
            h.append(f"<p>{p}</p>")
    return "\n".join(h)

def nav():
    return '''<nav class="nav scrolled" aria-label="Main">
  <div class="wrap">
    <a class="brand" href="/" aria-label="AZM Part Time home"><svg aria-hidden="true"><use href="#shift"/></svg><span class="wm" role="img" aria-label="AZM parttime"></span></a>
    <div class="links"><a href="/legal/">Docs and policies</a><a href="/legal/how-it-works/">How it works</a><a href="/#faq">Questions</a></div>
    <a class="btn pri get" href="/app">Get the app</a>
  </div>
</nav>'''

def side(active):
    items = "".join(f'<a href="/legal/{d["slug"]}/"{" aria-current=\"page\"" if d["slug"]==active else ""}>{d["title"]}</a>' for d in c.DOCS)
    return f'<nav class="docnav" aria-label="Docs and policies"><a href="/legal/"{" aria-current=\"page\"" if active=="" else ""}>All docs</a>{items}</nav>'

def footer():
    links = "".join(f'<a href="/legal/{d["slug"]}/">{d["title"]}</a>' for d in c.DOCS)
    return f'''<footer>
  <div class="wrap">
    <div><a class="brand" href="/" aria-label="AZM Part Time home"><svg aria-hidden="true"><use href="#shift"/></svg><span class="wm" role="img" aria-label="AZM parttime"></span></a><p class="endorse">an AfriZoneMart service</p></div>
    <div class="cols"><div><b>Docs and policies</b>{links}</div><div><b>Account</b><a href="https://portal.parttime.afrizonemart.com/register/INDIVIDUAL">Sign up</a><a href="https://portal.parttime.afrizonemart.com/signin">Sign in</a><a href="mailto:support@afrizonemart.com">support@afrizonemart.com</a></div></div>
    <div class="legal"><span>© 2026 AfriZoneMart. AZM Part Time.</span><span>Version {c.VERSION} · {c.DATE}</span></div>
  </div>
</footer>'''

def page(path, title, desc, main, active):
    canon = f"https://parttime.afrizonemart.com{path}"
    doc = f'''<!DOCTYPE html>
<html lang="en-NG">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{html.escape(title)} · AZM Part Time</title>
<meta name="description" content="{html.escape(desc)}">
<link rel="canonical" href="{canon}">
<meta name="theme-color" content="#F7F5EF" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0B0B2B" media="(prefers-color-scheme: dark)">
<meta property="og:type" content="article"><meta property="og:site_name" content="AZM Part Time">
<meta property="og:title" content="{html.escape(title)} · AZM Part Time"><meta property="og:description" content="{html.escape(desc)}"><meta property="og:url" content="{canon}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Raleway:wght@600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/legal/legal.css">
<script src="/legal/legal.js" defer></script>
</head>
<body class="doc">
<a class="skip" href="#main">Skip to content</a>
{sprite}{nav()}
<main id="main" class="wrap docwrap">
{side(active)}
{main}
</main>
{footer()}
</body>
</html>
'''
    p = os.path.join(out, path.strip("/"), "index.html")
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, "w", encoding="utf-8", newline="\n").write(doc)

for d in c.DOCS:
    toc = "".join(f'<li><a href="#{slugify(h)}">{re.sub(r"^\d+\.\s*", "", h)}</a></li>' for h, _ in d["sections"])
    secs = "\n".join(f'<section id="{slugify(h)}"><h2>{h}</h2>\n{body(ps)}</section>' for h, ps in d["sections"])
    main = f'''<article class="docbody">
  <p class="eyebrow">{d["kind"]} · Version {c.VERSION} · {c.DATE}</p>
  <h1>{d["title"]}</h1>
  <p class="lede">{d["summary"]}</p>
  <details class="toc" open><summary>On this page</summary><ol>{toc}</ol></details>
  {secs}
  <p class="docfoot">Questions about this page? Email <a href="mailto:support@afrizonemart.com">support@afrizonemart.com</a>.</p>
</article>'''
    page(f"/legal/{d['slug']}/", d["title"], d["summary"], main, d["slug"])

cards = "".join(f'<a class="doccard" href="/legal/{d["slug"]}/"><span class="eyebrow">{d["kind"]}</span><b>{d["title"]}</b><span>{d["summary"]}</span></a>' for d in c.DOCS)
hub = f'''<article class="docbody hub">
  <p class="eyebrow">Docs and policies · Version {c.VERSION} · {c.DATE}</p>
  <h1>How Part Time works, and the rules we all follow</h1>
  <p class="lede">Everything about using AZM Part Time in one place: how it works, the terms you accept when you sign up, how we look after your data and how you get paid.</p>
  <div class="docgrid">{cards}</div>
</article>'''
page("/legal/", "Docs and policies", "How AZM Part Time works, and its Terms of Service, Privacy Policy, Payment Terms, Code of Conduct, Sourcing Terms and identity checks.", hub, "")
print("built", len(c.DOCS) + 1, "pages")
