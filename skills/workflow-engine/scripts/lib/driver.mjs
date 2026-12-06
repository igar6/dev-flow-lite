/**
 * Whether a run is driven from the terminal, read off `orchestrator.driver` in
 * one place.
 *
 * A run is driven only by the person in the session: its driver is absent,
 * names no kind or is `terminal`. The freeze refuses any other kind, so every
 * reader asks here rather than reading the block its own way.
 *
 * Pure: no imports, no I/O.
 */

/** The `orchestrator.driver` block of a parsed state document, or null. */
function driverOf(doc) {
  const orchestrator = doc?.orchestrator;
  const driver = orchestrator && typeof orchestrator === 'object' ? orchestrator.driver : null;
  return driver && typeof driver === 'object' && !Array.isArray(driver) ? driver : null;
}

/**
 * Whether the run is watched from the terminal it runs in: its driver is
 * absent, names no kind or is `terminal`.
 */
export function isTerminalDriver(doc) {
  const driver = driverOf(doc);
  return driver === null || driver.kind === undefined || driver.kind === null || driver.kind === 'terminal';
}
