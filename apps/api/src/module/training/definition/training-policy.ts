/**
 * The method's decisions that are app policy and not schema, together here so changing one
 * means touching a file rather than migrating rows.
 */
export const TrainingPolicy = {
	/**
	 * Attempts per history page. The whole game travels inside each, so a page is measured in
	 * rows and not days: a 1000-exercise cycle is four trips, not one huge one.
	 */
	attemptPageSize: 250,
} as const;
