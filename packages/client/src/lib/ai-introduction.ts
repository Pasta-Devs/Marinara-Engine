// Starting, leaving and feeding the introduction to AI roleplay (#11696) from the rest of the app
import { useUIStore } from "../stores/ui.store";
import {
  FIRST_INTRODUCTION_CARD_ID,
  freshIntroduction,
  readIntroduction,
  withMadeInIntroduction,
  type IntroductionMade,
  type IntroductionStatus,
} from "./ai-introduction-state";

/** Finishing a replay also offers the introduction. Keep the place of anyone who left partway through. */
export function askAboutIntroduction() {
  const state = readIntroduction(useUIStore.getState().aiIntroduction);
  if (state?.status === "new" || state?.status === "running") return;
  useUIStore.setState({
    // Leaving on the first card can save a null id. Give it a place to resume so No keeps the Home reminder.
    aiIntroduction:
      state?.status === "left"
        ? { ...state, status: "new", card: state.card ?? FIRST_INTRODUCTION_CARD_ID }
        : freshIntroduction("new"),
  });
}

/** Plays it from the first card. One that is on screen already stays where it is. */
export function startIntroduction() {
  if (readIntroduction(useUIStore.getState().aiIntroduction)?.status === "running") return;
  useUIStore.setState({ aiIntroduction: freshIntroduction("running") });
}

/** Changes only the status, so a place that was left stays saved. */
export function setIntroductionStatus(status: IntroductionStatus) {
  const state = readIntroduction(useUIStore.getState().aiIntroduction);
  if (state) useUIStore.setState({ aiIntroduction: { ...state, status } });
}

/** Tells a running introduction what the person has just made. Costs a look at the saved state otherwise. */
export function noteMadeInIntroduction(key: keyof IntroductionMade, id: string | undefined) {
  if (!id) return;
  const { aiIntroduction } = useUIStore.getState();
  const next = withMadeInIntroduction(aiIntroduction, key, id);
  if (next !== aiIntroduction) useUIStore.setState({ aiIntroduction: next });
}
