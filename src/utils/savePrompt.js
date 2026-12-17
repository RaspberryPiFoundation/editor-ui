import { setHasShownSavePrompt } from "../redux/EditorSlice";
import { showLoginPrompt, showSavePrompt } from "./Notifications";

export const showSavePromptOnce = ({ user, hasShownSavePrompt, dispatch }) => {
  if (hasShownSavePrompt) {
    return;
  }

  user ? showSavePrompt() : showLoginPrompt();
  dispatch(setHasShownSavePrompt());
};
