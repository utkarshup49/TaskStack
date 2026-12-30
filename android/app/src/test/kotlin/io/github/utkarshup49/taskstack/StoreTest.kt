package io.github.utkarshup49.taskstack

import org.junit.Assert.assertEquals
import org.junit.Test

class StoreTest {
    @Test fun goesAcrossMonthsAndYears() {
        assertEquals("2026-12-31", Store.addDays("2027-01-01", -1))
        assertEquals("2028-02-29", Store.addDays("2028-03-01", -1))
        assertEquals("2026-12-16", Store.addDays("2026-12-30", -14))
        assertEquals("2026-12-30", Store.addDays("2026-12-29", 1))
    }
}
