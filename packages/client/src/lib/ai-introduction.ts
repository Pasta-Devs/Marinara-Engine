// Starting, leaving and feeding the introduction to AI roleplay (#11696) from the rest of the app
import { useUIStore } from "../stores/ui.store";
import {
  freshIntroduction,
  readIntroduction,
  withMadeInIntroduction,
  type IntroductionMade,
  type IntroductionStatus,
} from "./ai-introduction-state";

/** A new install that has not been asked yet: the tour's last card already offered it, so it is not asked again. */
export function declineIntroductionQuestion() {
  const state = readIntroduction(useUIStore.getState().aiIntroduction);
  if (state?.status === "new") setIntroductionStatus(state.card ? "left" : "no");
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
