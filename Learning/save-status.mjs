// The record's save status, shown beside the record (#saveStatus) and in AI Options (#optionSaved); host contract 3. Each save is
// numbered, and a completion counts only for the latest save of this page. Numbers start from the time the page opened, in
// milliseconds times 1000, so a late completion of an earlier save, or of a previous page, changes nothing. A failed save says
// whether a separate recovery copy was saved, and the reason the host gives with it is shown as the notice (saveNotices).
export const savingText='Saving…';
export const copyText='Saved a separate copy. Export your record before closing.';
export const failedText='Not saved. Export your record before closing.';

export function saveStatus(show,openedAt=Date.now()){
  let revision=openedAt*1000;
  return {
    get revision(){return revision;},
    saving(){revision++;show(savingText);return revision;},
    saved(value,computer){if(value!==revision)return false;show(`Saved on ${computer}`);return true;},
    failed(value){if(value==null||value.revision!==revision)return false;show(value.copy===true?copyText:failedText);return true;},
  };
}

// The reason for a failed save comes with saveFailed (HOST-CONTRACT.md, Saving) and is shown as the notice when the failure is the
// latest save's: an earlier save's reason, arriving after a newer save succeeded, is never shown. Once the latest save succeeds, the
// reason is cleared if it is still shown; a newer notice, or one the learner dismissed, is left as it is.
export function saveNotices(setNotice,shownNotice){
  let reason=null;
  return {
    failed(message){if(typeof message!=='string'||!message)return;reason=message;setNotice(message);},
    saved(){if(reason!==null&&shownNotice()===reason)setNotice('');reason=null;},
  };
}
