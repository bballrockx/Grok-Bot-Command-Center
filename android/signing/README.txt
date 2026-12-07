Signing for the sideload Android build is local only.

1. Create your own keystore (do not reuse a key that has been shared).
2. Copy keystore.properties.example to keystore.properties and fill in the values.
3. Keep the keystore and keystore.properties out of git.

The Gradle release config reads signing/keystore.properties when that file exists.
