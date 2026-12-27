package io.github.utkarshup49.taskstack

import org.junit.Assert.assertEquals
import org.junit.Test

class WebFilesTest {
    @Test fun version() { assertEquals(36, WebFiles.versionOf("const CACHE_NAME = 'taskstack-v36';")); assertEquals(0, WebFiles.versionOf("nothing")) }
    @Test fun types() { assertEquals("text/javascript", WebFiles.typeOf("js/core.js")); assertEquals("application/json", WebFiles.typeOf("manifest.webmanifest")) }
}
