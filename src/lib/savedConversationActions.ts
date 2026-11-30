/** Runs one explicit saved-history mutation and exposes lifecycle feedback to the UI. */
export async function runSavedConversationMutation(
  operation: () => void | Promise<unknown>,
  feedback: { pending: (active: boolean) => void; error: (message: string | null) => void }
): Promise<boolean> {
  feedback.pending(true);
  feedback.error(null);
  try {
    await operation();
    return true;
  } catch {
    feedback.error('Could not update saved sessions. Please try again.');
    return false;
  } finally {
    feedback.pending(false);
  }
}
