# Signing key

`embervale.jks` signs every build of the Android app (password `embervale`).
It is committed on purpose and is **not a secret**: like Android's own debug key,
it exists so each new APK installs over the previous one. Android only allows an
update when the signature matches, and uninstalling would delete the saved
characters, which live in the app's storage.

If the game is ever published on an app store, create a new private key for that
and keep it out of the repository.
