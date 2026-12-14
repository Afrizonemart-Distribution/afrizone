# Part Time docs and policies

The pages under `app/web-landing/legal/` are generated. Edit them here, not by hand:

- `content.py`: the text of every document, its `VERSION` and `DATE`.
- `build.py`: the page template (it reuses the landing page's logo sprite and `styles.css`).

```sh
cd app/web-landing
python ../tools/legal-docs/build.py .
```

**If you change the Terms, Privacy Policy, Payment Terms or Code of Conduct in a way people must agree to again:**
1. Bump `VERSION` and `DATE` in `content.py` and rebuild.
2. Bump `TERMS_VERSION` in `app/server/src/services/terms.ts` to match.

Everyone whose accepted version is different is then asked to accept again in the app.

The text has not been reviewed by a lawyer. Have it reviewed (Nigerian employment/contractor law, NDPA 2023, NIMC consent) before relying on it.
