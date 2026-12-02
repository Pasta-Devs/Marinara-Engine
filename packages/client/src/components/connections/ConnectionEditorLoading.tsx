/**
 * The Connection editor's loading shimmer. Its own module, so the settings windows can show it while the lazily loaded
 * editor's code is still on its way (#10105): the space the fields take appears with the window, not under a later tap.
 */
export function ConnectionEditorLoading() {
  return (
    <div className="flex flex-1 items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="shimmer h-8 w-48 rounded-xl" />
        <div className="shimmer h-4 w-32 rounded-xl" />
      </div>
    </div>
  );
}
