/**
 * UI and question translations for EN | हिंदी | मराठी.
 *
 * Guardrail: client quotes and pasted messages are NEVER translated or rewritten.
 * All client quotes remain 100% verbatim in the client's own words.
 */
import type { ChecklistKind, Counts, DecisionId, Heading, Question, ReasonKind, Status, Verdict } from './core/types';
import { infoFor } from './core/catalog';
import type { BriefStatus } from './store';

export type Lang = 'en' | 'hi' | 'mr';
export type Theme = 'light' | 'dark';

const LANG_KEY = 'briefready.lang.v1';
const THEME_KEY = 'briefready.theme.v1';

export function loadLang(): Lang {
  try {
    const v = window.localStorage.getItem(LANG_KEY);
    return v === 'hi' || v === 'mr' ? v : 'en';
  } catch {
    return 'en';
  }
}

export function saveLang(lang: Lang): void {
  try {
    window.localStorage.setItem(LANG_KEY, lang);
  } catch {
    /* ignore */
  }
}

export function loadTheme(): Theme {
  try {
    const v = window.localStorage.getItem(THEME_KEY);
    return v === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveTheme(theme: Theme): void {
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* ignore */
  }
}

export const LANG_LABELS: Record<Lang, string> = {
  en: 'EN',
  hi: 'हिंदी',
  mr: 'मराठी',
};

export interface UiStrings {
  motto: string;
  testSetLink: string;
  sourceCodeLink: string;
  darkMode: string;
  lightMode: string;
  hello: (name: string) => string;
  demoBadge: string;
  editStudio: string;
  switchAccount: string;
  signOut: string;
  studioPlaceholder: string;
  nameLabel: string;
  studioLabel: string;
  emailLabel: string;
  pinLabel: string;
  save: string;
  cancel: string;
  /* AuthGate */
  authHeading: string;
  authSub: string;
  demoBtn: string;
  demoHint: string;
  orCreateProfile: string;
  createProfileTab: string;
  savedProfilesTab: string;
  createEnterBtn: string;
  signInBtn: string;
  localPrivacyLock: string;
  /* Start */
  heroTitle: string;
  heroLeadBefore: string;
  heroLeadConfirmed: string;
  heroLeadMid1: string;
  heroLeadUnclear: string;
  heroLeadMid2: string;
  heroLeadMissing: string;
  heroLeadAfter: string;
  pasteLabel: string;
  pastePlaceholder: string;
  characters: string;
  hideSelected: string;
  checkRequest: string;
  checking: string;
  orCtrlEnter: string;
  emptyHint: string;
  selectWordsHint: string;
  micStart: string;
  micStop: string;
  micListening: string;
  samplesHeading: string;
  samplesPrintNote: string;
  privacyDefault: string;
  myBriefs: string;
  myBriefsSub: string;
  searchBriefsPlaceholder: string;
  noMatchingBriefs: string;
  editTitle: string;
  deleteCheckAria: string;
  deleteBtn: string;
  methodHeading: string;
  /* Review */
  addReplyBtn: string;
  addAnotherReplyBtn: string;
  checkAnotherBtn: string;
  checkScopeCreepBtn: string;
  navWhatChanged: string;
  navBrief: string;
  navChecklist: string;
  navQuestions: string;
  navEditCopy: string;
  navClientReplied: string;
  navCheckSummary: string;
  copyQuickLabel: string;
  originalMessage: string;
  theConversation: string;
  originalChat: string;
  unchanged: string;
  tipText: string;
  draftBrief: string;
  filterAll: string;
  filterOpen: string;
  filterConfirmed: string;
  checklistLabel: string;
  pickedByYou: string;
  pickedFromWords: string;
  pickFromWordsBtn: string;
  priceGroup: string;
  startGroup: string;
  otherPointsMsg: string;
  otherPointsConv: string;
  unclearWording: string;
  footerRule: string;
  addDetailLink: string;
  whyItMatters: string;
  hideWhy: string;
  askLabel: string;
  nothingMsg: string;
  nothingConv: string;
  nothingNotChecked: string;
  removeBtn: string;
  linkItBtn: string;
  deliverablesHeading: string;
  toDeliver: string;
  mustNotInclude: string;
  nothingDeliverYet: string;
  nothingBuildYet: string;
  questionsHeading: string;
  questionsIntro: (selected: number, total: number) => string;
  noOpenQuestions: string;
  blocksPrice: string;
  yourAssumption: string;
  vagueWordTag: string;
  answerWanted: string;
  editBtn: string;
  doneBtn: string;
  undoEditBtn: string;
  hintsToggle: string;
  editAndCopyHeading: string;
  tabWhatsapp: string;
  tabEmail: string;
  tabBrief: string;
  tabChecklist: string;
  shortWhatsapp: string;
  shortEmail: string;
  shortBrief: string;
  shortChecklist: string;
  copyThisText: string;
  copiedLabel: string;
  copySignOff: string;
  openInWhatsApp: string;
  printBtn: string;
  printDesc: string;
  editedByYou: string;
  resetGenerated: string;
  editBeforeCopyNote: string;
  /* Scope creep */
  scopeTitle: string;
  scopeSub: string;
  scopePlaceholder: string;
  scopeRunBtn: string;
  scopeNewBadge: string;
  scopeInBadge: string;
  scopeRuledOutNote: string;
  scopeNoneFound: string;
  scopeCopyReply: string;
  /* Reply & Changes */
  replyHeadingFirst: string;
  replyHeadingNext: string;
  replySub: string;
  replyLabel: string;
  replyPlaceholder: string;
  updateBriefBtn: string;
  useSampleReplyBtn: string;
  whatChangedOne: string;
  whatChangedMany: string;
  beforeReply: string;
  withReply: string;
  verdictDidNotMove: string;
  settlesQuestion: string;
  stillToAsk: string;
  notAnsweredByReply: string;
  removeReply: string;
  /* Summary */
  checkSummaryHeading: string;
  blockedClaimsHeading: string;
  noBlockedClaims: string;
  showRawPointers: string;
  hideRawPointers: string;
  /* Status & Chips */
  status: Record<Status, string>;
  briefStatuses: Record<BriefStatus, string>;
  kindNames: Record<ChecklistKind, string>;
  headingNames: Record<Heading, string>;
  clientSaid: string;
  clientSaidLimit: string;
  toBeConfirmed: string;
  ruledOutClient: string;
  keywordMatch: string;
  setAsideYou: string;
  answeredSince: string;
  ruledOutEarlier: string;
  youAddedNotConfirmed: string;
}

const EN: UiStrings = {
  motto: 'No quote, no claim.',
  testSetLink: 'Test set and results',
  sourceCodeLink: 'Source code',
  darkMode: 'Dark',
  lightMode: 'Light',
  hello: (name) => `Hello, ${name}`,
  demoBadge: 'Demo',
  editStudio: 'Edit studio name',
  switchAccount: 'Switch account',
  signOut: 'Sign out',
  studioPlaceholder: 'Studio or freelancer name (for PDF)',
  nameLabel: 'Your name (required)',
  studioLabel: 'Studio / Freelancer brand name (optional)',
  emailLabel: 'Email (optional, stored locally only)',
  pinLabel: 'PIN / Password (optional, local hash only)',
  save: 'Save',
  cancel: 'Cancel',
  authHeading: 'Sign in to BriefReady',
  authSub: '100% local-first workspace. Your profile and saved briefs stay strictly in this browser’s localStorage — zero servers, zero tracking.',
  demoBtn: 'Continue as Priya (1-Click Demo)',
  demoHint: 'Instant demo entry as Priya — no sign-up needed.',
  orCreateProfile: 'Or use a local freelancer profile',
  createProfileTab: 'Create local profile',
  savedProfilesTab: 'Saved local profiles',
  createEnterBtn: 'Create profile & enter',
  signInBtn: 'Sign in',
  localPrivacyLock: 'Zero backend database. Zero external auth. Client phone numbers and emails are masked before any AI call.',
  heroTitle: 'Check a client’s request before you give a price',
  heroLeadBefore: 'Paste the message a client sent you. BriefReady shows what is ',
  heroLeadConfirmed: 'confirmed',
  heroLeadMid1: ', what is ',
  heroLeadUnclear: 'unclear',
  heroLeadMid2: ' and what is ',
  heroLeadMissing: 'missing',
  heroLeadAfter: ', in the client’s own words, and gives you the questions to send back. When the client replies, paste the reply and the brief is updated. It never fills a gap with a guess.',
  pasteLabel: 'The client’s message',
  pastePlaceholder: 'Paste the request here, exactly as the client wrote it. English, Hinglish, Hindi, Marathi or a WhatsApp chat.',
  characters: 'characters',
  hideSelected: 'Hide selected words from the AI',
  checkRequest: 'Check this request',
  checking: 'Checking…',
  orCtrlEnter: 'or press Ctrl + Enter',
  emptyHint: 'Paste the client’s message first, or open a sample.',
  selectWordsHint: 'Select the words in the box first, then press this button.',
  micStart: 'Speak request',
  micStop: 'Stop mic',
  micListening: 'Listening…',
  samplesHeading: 'No request at hand? Try a sample',
  samplesPrintNote: 'Samples open at once with a saved set of AI pointers, so they work even when the AI is busy. Most of them include one claim that is not in the message, so you can see it being blocked. The bakery sample also has a reply from the client to add.',
  privacyDefault: 'Phone numbers and email addresses are hidden from the AI before anything is sent. Nothing is stored on a server.',
  myBriefs: 'My Briefs',
  myBriefsSub: 'Saved in this browser only. Nobody else can see them.',
  searchBriefsPlaceholder: 'Search briefs by title or message…',
  noMatchingBriefs: 'No briefs match your search.',
  editTitle: 'Rename brief',
  deleteCheckAria: 'Delete this saved check',
  deleteBtn: 'Delete',
  methodHeading: 'The rule behind it: no quote, no claim',
  addReplyBtn: 'Add the client’s reply',
  addAnotherReplyBtn: 'Add another reply',
  checkAnotherBtn: 'Check another request',
  checkScopeCreepBtn: 'Check Scope Creep',
  navWhatChanged: 'What changed',
  navBrief: 'Brief',
  navChecklist: 'Checklist',
  navQuestions: 'Questions',
  navEditCopy: 'Edit and copy',
  navClientReplied: 'Client replied?',
  navCheckSummary: 'Check summary',
  copyQuickLabel: 'Copy',
  originalMessage: 'Original message',
  theConversation: 'The conversation',
  originalChat: 'Original chat',
  unchanged: 'unchanged',
  tipText: 'select any words above to link them to a decision yourself. Click a highlight to see why it has its label.',
  draftBrief: 'Draft brief',
  filterAll: 'All',
  filterOpen: 'Unclear and missing',
  filterConfirmed: 'Confirmed',
  checklistLabel: 'Checklist:',
  pickedByYou: 'picked by you.',
  pickedFromWords: 'picked from the client’s words',
  pickFromWordsBtn: 'Pick it from the client’s words',
  priceGroup: 'Needed before giving a price',
  startGroup: 'Needed before starting work',
  otherPointsMsg: 'Other points in the message',
  otherPointsConv: 'Other points in the conversation',
  unclearWording: 'Unclear wording',
  footerRule: 'Items marked To be confirmed are not yet included in the price or timeline.',
  addDetailLink: '+ Add a detail yourself',
  whyItMatters: 'Why it matters',
  hideWhy: 'Hide why it matters',
  askLabel: 'Ask:',
  nothingMsg: 'Nothing in the message speaks to this.',
  nothingConv: 'Nothing in the conversation speaks to this.',
  nothingNotChecked: 'Not checked, because the AI step did not run. Select words in the message to link them yourself.',
  removeBtn: 'Remove',
  linkItBtn: 'Yes, the client said this: link it',
  deliverablesHeading: 'Deliverables checklist',
  toDeliver: 'To deliver',
  mustNotInclude: 'Must not include',
  nothingDeliverYet: 'Nothing to deliver is stated clearly yet. The questions below will get you there.',
  nothingBuildYet: 'Nothing to build is stated clearly yet.',
  questionsHeading: 'Questions for the client',
  questionsIntro: (selected, total) => `Tick the ones to send. Blockers come first and the first five are ticked for you. ${selected} of ${total} selected.`,
  noOpenQuestions: 'No open questions. Every decision on the list is confirmed in the client’s own words.',
  blocksPrice: 'Blocks the price',
  yourAssumption: 'Your assumption',
  vagueWordTag: 'Vague wording',
  answerWanted: 'Answer wanted:',
  editBtn: 'Edit',
  doneBtn: 'Done',
  undoEditBtn: 'Undo edit',
  hintsToggle: 'Add a short note to each question saying what kind of answer is wanted (a date, a list). It never suggests the answer.',
  editAndCopyHeading: 'Edit and copy',
  tabWhatsapp: 'Questions for WhatsApp',
  tabEmail: 'Questions for email',
  tabBrief: 'Draft brief',
  tabChecklist: 'Deliverables checklist',
  shortWhatsapp: 'WhatsApp message',
  shortEmail: 'Email',
  shortBrief: 'Brief',
  shortChecklist: 'Checklist',
  copyThisText: 'Copy this text',
  copiedLabel: '✓ Copied',
  copySignOff: 'Copy Sign-Off',
  openInWhatsApp: 'Open in WhatsApp',
  printBtn: 'Print or save as PDF',
  printDesc: 'A clean sheet of the brief: the client’s messages, every decision with its source, the checklist and the open questions.',
  editedByYou: 'Edited by you.',
  resetGenerated: 'Reset to the generated text',
  editBeforeCopyNote: 'You can edit this text before you copy it.',
  scopeTitle: 'Mid-Project Scope-Creep Check',
  scopeSub: 'Paste a new message from the client during the project. Any newly requested features or pages not in your original Confirmed brief are flagged verbatim.',
  scopePlaceholder: 'Paste the client’s mid-project message (e.g. "Can you also add a blog, WhatsApp chat, and a Gallery page?")',
  scopeRunBtn: 'Check Scope Creep',
  scopeNewBadge: 'New Scope Request — Outside Original Brief',
  scopeInBadge: 'Already in Confirmed Brief',
  scopeRuledOutNote: 'Previously ruled out in original brief',
  scopeNoneFound: 'No new feature or page requests outside the original confirmed brief were detected.',
  scopeCopyReply: 'Copy Scope Change Reply',
  replyHeadingFirst: 'Has the client replied?',
  replyHeadingNext: 'Another reply from the client?',
  replySub: 'Paste the reply and this brief is updated, not started again. A line the reply settles turns to “Client said”, with the reply’s own words. What it leaves vague stays Unclear. If it disagrees with an earlier message, you see both answers.',
  replyLabel: 'The client’s reply',
  replyPlaceholder: 'Paste what the client wrote back, exactly as they wrote it.',
  updateBriefBtn: 'Update the brief with this reply',
  useSampleReplyBtn: 'Use the sample reply',
  whatChangedOne: 'What the reply changed',
  whatChangedMany: 'What each reply changed',
  beforeReply: 'Before the reply',
  withReply: 'With the reply',
  verdictDidNotMove: 'The verdict did not move:',
  settlesQuestion: 'Settles the question:',
  stillToAsk: 'Still to ask:',
  notAnsweredByReply: 'Not answered by this reply:',
  removeReply: 'Remove',
  checkSummaryHeading: 'Check summary',
  blockedClaimsHeading: 'Blocked claims',
  noBlockedClaims: 'None. Every phrase that was pointed at is in the message it was pointed at in.',
  showRawPointers: 'Show the raw pointers',
  hideRawPointers: 'Hide the raw pointers',
  status: {
    confirmed: 'Confirmed',
    unclear: 'Unclear',
    missing: 'Missing',
    'not-checked': 'Not checked',
  },
  briefStatuses: {
    'Needs Reply': 'Needs Reply',
    Quoted: 'Quoted',
    Won: 'Won',
    Lost: 'Lost',
  },
  kindNames: {
    website: 'Website',
    app: 'Mobile app',
    brand: 'Logo and branding',
    general: 'Other project',
  },
  headingNames: {
    deliverables: 'Deliverables',
    features: 'Features',
    constraints: 'Constraints',
    dates: 'Dates',
    responsibilities: 'Responsibilities',
  },
  clientSaid: 'Client said',
  clientSaidLimit: 'Client said (a limit)',
  toBeConfirmed: 'To be confirmed',
  ruledOutClient: 'Ruled out by the client',
  keywordMatch: 'Keyword match, not checked',
  setAsideYou: 'Set aside by you',
  answeredSince: 'Earlier wording, answered since',
  ruledOutEarlier: 'Ruled out earlier, asked for since',
  youAddedNotConfirmed: 'You added (not confirmed)',
};

const HI: UiStrings = {
  motto: 'कोई उद्धरण नहीं, तो कोई दावा नहीं।',
  testSetLink: 'टेस्ट सेट और परिणाम',
  sourceCodeLink: 'सोर्स कोड',
  darkMode: 'डार्क',
  lightMode: 'लाइट',
  hello: (name) => `नमस्ते, ${name}`,
  demoBadge: 'डेमो',
  editStudio: 'स्टूडियो नाम बदलें',
  switchAccount: 'खाता बदलें',
  signOut: 'साइन आउट',
  studioPlaceholder: 'स्टूडियो या फ्रीलांसर का नाम (PDF के लिए)',
  nameLabel: 'आपका नाम (आवश्यक)',
  studioLabel: 'स्टूडियो / ब्रांड का नाम (वैकल्पिक)',
  emailLabel: 'ईमेल (वैकल्पिक, केवल ब्राउज़र में)',
  pinLabel: 'PIN / पासवर्ड (वैकल्पिक, केवल स्थानीय हैश)',
  save: 'सहेजें',
  cancel: 'रद्द करें',
  authHeading: 'BriefReady में साइन इन करें',
  authSub: '100% लोकल-फर्स्ट वर्कस्पेस। आपका प्रोफ़ाइल और सहेजे गए ब्रीफ केवल इस ब्राउज़र के localStorage में रहते हैं — कोई सर्वर नहीं, कोई ट्रैकिंग नहीं।',
  demoBtn: 'Continue as Priya (1-Click Demo)',
  demoHint: 'बिना साइन-अप के तुरंत Priya (Demo) के रूप में प्रवेश करें।',
  orCreateProfile: 'या स्थानीय फ्रीलांसर प्रोफ़ाइल उपयोग करें',
  createProfileTab: 'नया लोकल प्रोफ़ाइल',
  savedProfilesTab: 'सहेजे गए प्रोफ़ाइल',
  createEnterBtn: 'प्रोफ़ाइल बनाएं और आगे बढ़ें',
  signInBtn: 'साइन इन करें',
  localPrivacyLock: 'कोई बैकएंड डेटाबेस नहीं। क्लाइंट के फ़ोन और ईमेल AI कॉल से पहले छिपा दिए जाते हैं।',
  heroTitle: 'कीमत बताने से पहले क्लाइंट की ज़रूरत जांचें',
  heroLeadBefore: 'क्लाइंट का भेजा संदेश पेस्ट करें। BriefReady दिखाता है कि क्या ',
  heroLeadConfirmed: 'पक्का (Confirmed)',
  heroLeadMid1: ' है, क्या ',
  heroLeadUnclear: 'अस्पष्ट (Unclear)',
  heroLeadMid2: ' है और क्या ',
  heroLeadMissing: 'गायब (Missing)',
  heroLeadAfter: ' है — क्लाइंट के अपने शब्दों में, और वापस पूछने के लिए सवाल देता है। जवाब आने पर वह भी पेस्ट करें और ब्रीफ अपडेट हो जाता है।',
  pasteLabel: 'क्लाइंट का संदेश',
  pastePlaceholder: 'क्लाइंट का संदेश बिल्कुल वैसे ही पेस्ट करें — अंग्रेज़ी, हिंग्लिश, हिंदी, मराठी या WhatsApp चैट।',
  characters: 'अक्षर',
  hideSelected: 'चुने हुए शब्द AI से छिपाएं',
  checkRequest: 'इस अनुरोध की जांच करें',
  checking: 'जांच हो रही है…',
  orCtrlEnter: 'या Ctrl + Enter दबाएं',
  emptyHint: 'पहले क्लाइंट का संदेश पेस्ट करें, या कोई सैंपल खोलें।',
  selectWordsHint: 'पहले बॉक्स में शब्द चुनें, फिर यह बटन दबाएं।',
  micStart: 'बोलकर लिखें',
  micStop: 'माइक बंद करें',
  micListening: 'सुन रहा है…',
  samplesHeading: 'अभी कोई संदेश नहीं है? सैंपल आज़माएं',
  samplesPrintNote: 'सैंपल सहेजे गए AI पॉइंटर्स के साथ तुरंत खुलते हैं। इनमें से अधिकतर में एक गलत दावा जानबूझकर रखा गया है ताकि आप उसे ब्लॉक होते देख सकें।',
  privacyDefault: 'कुछ भी भेजने से पहले फ़ोन नंबर और ईमेल AI से छिपा दिए जाते हैं। सर्वर पर कुछ भी सेव नहीं होता।',
  myBriefs: 'मेरे ब्रीफ (My Briefs)',
  myBriefsSub: 'केवल इस ब्राउज़र में सहेजे गए। कोई और इन्हें नहीं देख सकता।',
  searchBriefsPlaceholder: 'शीर्षक या संदेश से खोजें…',
  noMatchingBriefs: 'आपकी खोज से कोई ब्रीफ मेल नहीं खाता।',
  editTitle: 'नाम बदलें',
  deleteCheckAria: 'यह सहेजा गया ब्रीफ हटाएं',
  deleteBtn: 'हटाएं',
  methodHeading: 'मूल नियम: कोई उद्धरण नहीं, तो कोई दावा नहीं',
  addReplyBtn: 'क्लाइंट का जवाब जोड़ें',
  addAnotherReplyBtn: 'एक और जवाब जोड़ें',
  checkAnotherBtn: 'दूसरा संदेश जांचें',
  checkScopeCreepBtn: 'स्कोप-क्रीप जांचें',
  navWhatChanged: 'क्या बदला',
  navBrief: 'ब्रीफ',
  navChecklist: 'चेकलिस्ट',
  navQuestions: 'सवाल',
  navEditCopy: 'संपादित और कॉपी',
  navClientReplied: 'क्लाइंट का जवाब?',
  navCheckSummary: 'जांच सारांश',
  copyQuickLabel: 'कॉपी',
  originalMessage: 'मूल संदेश',
  theConversation: 'पूरी बातचीत',
  originalChat: 'मूल चैट',
  unchanged: 'अपरिवर्तित',
  tipText: 'किसी निर्णय से जोड़ने के लिए ऊपर कोई भी शब्द चुनें। लेबल का कारण देखने के लिए हाइलाइट पर क्लिक करें।',
  draftBrief: 'ड्राफ्ट ब्रीफ',
  filterAll: 'सभी',
  filterOpen: 'अस्पष्ट और गायब',
  filterConfirmed: 'पक्का',
  checklistLabel: 'चेकलिस्ट:',
  pickedByYou: 'आपने चुना।',
  pickedFromWords: 'क्लाइंट के शब्दों से चुना गया',
  pickFromWordsBtn: 'क्लाइंट के शब्दों से चुनें',
  priceGroup: 'कीमत देने से पहले आवश्यक',
  startGroup: 'काम शुरू करने से पहले आवश्यक',
  otherPointsMsg: 'संदेश में अन्य बिंदु',
  otherPointsConv: 'बातचीत में अन्य बिंदु',
  unclearWording: 'अस्पष्ट शब्दावली',
  footerRule: '‘पुष्टि बाकी’ चिह्नित बिंदु अभी कीमत या समय-सीमा में शामिल नहीं हैं।',
  addDetailLink: '+ खुद विवरण जोड़ें',
  whyItMatters: 'यह क्यों ज़रूरी है',
  hideWhy: 'कारण छिपाएं',
  askLabel: 'पूछें:',
  nothingMsg: 'संदेश में इस बारे में कुछ नहीं कहा गया है।',
  nothingConv: 'बातचीत में इस बारे में कुछ नहीं कहा गया है।',
  nothingNotChecked: 'जांचा नहीं गया, क्योंकि AI चरण नहीं चला। शब्द चुनकर खुद जोड़ें।',
  removeBtn: 'हटाएं',
  linkItBtn: 'हाँ, क्लाइंट ने यही कहा: जोड़ें',
  deliverablesHeading: 'डिलिवरेबल्स चेकलिस्ट',
  toDeliver: 'बनाकर देना है',
  mustNotInclude: 'शामिल नहीं करना है',
  nothingDeliverYet: 'अभी तक कुछ स्पष्ट रूप से तय नहीं है। नीचे के सवाल मदद करेंगे।',
  nothingBuildYet: 'अभी बनाने के लिए कुछ स्पष्ट नहीं है।',
  questionsHeading: 'क्लाइंट से पूछने के सवाल',
  questionsIntro: (selected, total) => `भेजने वाले सवाल चुनें। कीमत रोकने वाले सवाल पहले हैं। ${total} में से ${selected} चुने गए।`,
  noOpenQuestions: 'कोई खुला सवाल नहीं। सभी निर्णय क्लाइंट के शब्दों में पक्के हैं।',
  blocksPrice: 'कीमत रोकता है',
  yourAssumption: 'आपका अनुमान',
  vagueWordTag: 'अस्पष्ट शब्द',
  answerWanted: 'जवाब का रूप:',
  editBtn: 'संपादित करें',
  doneBtn: 'हो गया',
  undoEditBtn: 'संपादन हटाएं',
  hintsToggle: 'हर सवाल के साथ बताएं कि किस तरह का जवाब चाहिए (तारीख, सूची)। यह कोई उत्तर नहीं सुझाता।',
  editAndCopyHeading: 'संपादित करें और कॉपी करें',
  tabWhatsapp: 'WhatsApp के लिए सवाल',
  tabEmail: 'ईमेल के लिए सवाल',
  tabBrief: 'ड्राफ्ट ब्रीफ',
  tabChecklist: 'डिलिवरेबल्स चेकलिस्ट',
  shortWhatsapp: 'WhatsApp संदेश',
  shortEmail: 'ईमेल',
  shortBrief: 'ब्रीफ',
  shortChecklist: 'चेकलिस्ट',
  copyThisText: 'यह टेक्स्ट कॉपी करें',
  copiedLabel: '✓ कॉपी हो गया',
  copySignOff: 'Sign-Off कॉपी करें',
  openInWhatsApp: 'WhatsApp में खोलें',
  printBtn: 'प्रिंट या PDF सेव करें',
  printDesc: 'साफ-सुथरा ब्रीफ शीट: क्लाइंट के संदेश, हर निर्णय का स्रोत, चेकलिस्ट और खुले सवाल।',
  editedByYou: 'आपने संपादित किया।',
  resetGenerated: 'मूल टेक्स्ट पर रीसेट करें',
  editBeforeCopyNote: 'कॉपी करने से पहले आप इस टेक्स्ट को बदल सकते हैं।',
  scopeTitle: 'मिड-प्रोजेक्ट स्कोप-क्रीप जांच',
  scopeSub: 'प्रोजेक्ट के दौरान क्लाइंट का नया संदेश पेस्ट करें। मूल Confirmed ब्रीफ से बाहर के नए फीचर या पेज अलग दिखेंगे।',
  scopePlaceholder: 'क्लाइंट का नया संदेश पेस्ट करें (उदा. "क्या आप ब्लॉग और गैलरी पेज भी जोड़ सकते हैं?")',
  scopeRunBtn: 'स्कोप-क्रीप जांचें',
  scopeNewBadge: 'New Scope Request — Outside Original Brief',
  scopeInBadge: 'मूल ब्रीफ में पहले से शामिल',
  scopeRuledOutNote: 'मूल ब्रीफ में पहले मना किया गया था',
  scopeNoneFound: 'मूल पक्के ब्रीफ के बाहर कोई नया फीचर या पेज अनुरोध नहीं मिला।',
  scopeCopyReply: 'स्कोप बदलाव जवाब कॉपी करें',
  replyHeadingFirst: 'क्या क्लाइंट ने जवाब दिया?',
  replyHeadingNext: 'क्लाइंट का एक और जवाब?',
  replySub: 'जवाब पेस्ट करें और यही ब्रीफ अपडेट होगा। जो बात जवाब में साफ़ हुई वह "Client said" बनेगी। टकराव होने पर दोनों जवाब साथ दिखेंगे।',
  replyLabel: 'क्लाइंट का जवाब',
  replyPlaceholder: 'क्लाइंट ने जो जवाब भेजा, बिल्कुल वैसे ही पेस्ट करें।',
  updateBriefBtn: 'इस जवाब से ब्रीफ अपडेट करें',
  useSampleReplyBtn: 'सैंपल जवाब उपयोग करें',
  whatChangedOne: 'जवाब से क्या बदला',
  whatChangedMany: 'हर जवाब से क्या बदला',
  beforeReply: 'जवाब से पहले',
  withReply: 'जवाब के साथ',
  verdictDidNotMove: 'निर्णय नहीं बदला:',
  settlesQuestion: 'यह सवाल हल हुआ:',
  stillToAsk: 'अभी पूछना बाकी:',
  notAnsweredByReply: 'इस जवाब में उत्तर नहीं मिला:',
  removeReply: 'हटाएं',
  checkSummaryHeading: 'जांच सारांश',
  blockedClaimsHeading: 'ब्लॉक किए गए दावे',
  noBlockedClaims: 'कोई नहीं। हर दावा क्लाइंट के संदेश में मौजूद था।',
  showRawPointers: 'रॉ पॉइंटर्स दिखाएं',
  hideRawPointers: 'रॉ पॉइंटर्स छिपाएं',
  status: {
    confirmed: 'पक्का',
    unclear: 'अस्पष्ट',
    missing: 'गायब',
    'not-checked': 'जांचा नहीं',
  },
  briefStatuses: {
    'Needs Reply': 'जवाब बाकी',
    Quoted: 'कोट भेजा',
    Won: 'मिला (Won)',
    Lost: 'खोया (Lost)',
  },
  kindNames: {
    website: 'वेबसाइट',
    app: 'मोबाइल ऐप',
    brand: 'लोगो और ब्रांडिंग',
    general: 'अन्य प्रोजेक्ट',
  },
  headingNames: {
    deliverables: 'डिलिवरेबल्स',
    features: 'फीचर्स',
    constraints: 'शर्तें और बजट',
    dates: 'तारीखें',
    responsibilities: 'जिम्मेदारियाँ',
  },
  clientSaid: 'क्लाइंट ने कहा',
  clientSaidLimit: 'क्लाइंट ने कहा (सीमा)',
  toBeConfirmed: 'पुष्टि बाकी',
  ruledOutClient: 'क्लाइंट ने मना किया',
  keywordMatch: 'कीवर्ड मिलान, जांचा नहीं',
  setAsideYou: 'आपने अलग रखा',
  answeredSince: 'पुराना कथन, बाद में जवाब मिला',
  ruledOutEarlier: 'पहले मना किया, बाद में मांगा',
  youAddedNotConfirmed: 'आपने जोड़ा (पुष्टि बाकी)',
};

const MR: UiStrings = {
  motto: 'उद्धरण नाही, तर दावा नाही.',
  testSetLink: 'चाचणी संच व निकाल',
  sourceCodeLink: 'सोर्स कोड',
  darkMode: 'डार्क',
  lightMode: 'लाइट',
  hello: (name) => `नमस्कार, ${name}`,
  demoBadge: 'डेमो',
  editStudio: 'स्टुडिओ नाव बदला',
  switchAccount: 'खाते बदला',
  signOut: 'साइन आउट',
  studioPlaceholder: 'स्टुडिओ किंवा फ्रीलान्सरचे नाव (PDF साठी)',
  nameLabel: 'तुमचे नाव (आवश्यक)',
  studioLabel: 'स्टुडिओ / ब्रँड नाव (ऐच्छिक)',
  emailLabel: 'ईमेल (ऐच्छिक, फक्त ब्राउझरमध्ये)',
  pinLabel: 'PIN / पासवर्ड (ऐच्छिक, फक्त स्थानिक हॅश)',
  save: 'जतन करा',
  cancel: 'रद्द करा',
  authHeading: 'BriefReady मध्ये साइन इन करा',
  authSub: '100% लोकल-फर्स्ट वर्कस्पेस. तुमचे प्रोफाइल आणि ब्रीफ्स फक्त या ब्राउझरच्या localStorage मध्ये राहतात — कोणताही सर्व्हर नाही.',
  demoBtn: 'Continue as Priya (1-Click Demo)',
  demoHint: 'साइन-अपशिवाय एका क्लिकवर Priya (Demo) म्हणून प्रवेश करा.',
  orCreateProfile: 'किंवा स्थानिक फ्रीलान्सर प्रोफाइल वापरा',
  createProfileTab: 'नवीन लोकल प्रोफाइल',
  savedProfilesTab: 'जतन केलेले प्रोफाइल',
  createEnterBtn: 'प्रोफाइल तयार करा व पुढे जा',
  signInBtn: 'साइन इन करा',
  localPrivacyLock: 'बॅकएंड डेटाबेस नाही. AI कॉलपूर्वी क्लायंटचे फोन नंबर आणि ईमेल लपवले जातात.',
  heroTitle: 'दर सांगण्यापूर्वी क्लायंटची मागणी तपासा',
  heroLeadBefore: 'क्लायंटने पाठवलेला संदेश पेस्ट करा. BriefReady दाखवते की काय ',
  heroLeadConfirmed: 'निश्चित (Confirmed)',
  heroLeadMid1: ' आहे, काय ',
  heroLeadUnclear: 'अस्पष्ट (Unclear)',
  heroLeadMid2: ' आहे आणि काय ',
  heroLeadMissing: 'गहाळ (Missing)',
  heroLeadAfter: ' आहे — क्लायंटच्याच शब्दांत, आणि परत विचारण्याचे प्रश्न देते. उत्तर आल्यावर ते पेस्ट करताच ब्रीफ अपडेट होते.',
  pasteLabel: 'क्लायंटचा संदेश',
  pastePlaceholder: 'क्लायंटचा संदेश जसा आहे तसा पेस्ट करा — इंग्रजी, हिंग्लिश, हिंदी, मराठी किंवा WhatsApp चॅट.',
  characters: 'अक्षरे',
  hideSelected: 'निवडलेले शब्द AI पासून लपवा',
  checkRequest: 'हा संदेश तपासा',
  checking: 'तपासत आहे…',
  orCtrlEnter: 'किंवा Ctrl + Enter दाबा',
  emptyHint: 'आधी क्लायंटचा संदेश पेस्ट करा, किंवा नमुना उघडा.',
  selectWordsHint: 'आधी बॉक्समधील शब्द निवडा, मग हे बटण दाबा.',
  micStart: 'बोलून लिहा',
  micStop: 'माइक थांबवा',
  micListening: 'ऐकत आहे…',
  samplesHeading: 'सध्या संदेश नाही? नमुना पहा',
  samplesPrintNote: 'नमुने जतन केलेल्या AI पॉइंटर्ससह लगेच उघडतात. बहुतेक नमुन्यांमध्ये एक खोटा दावा मुद्दाम ठेवला आहे जेणेकरून तो ब्लॉक होताना दिसेल.',
  privacyDefault: 'काहीही पाठवण्यापूर्वी फोन नंबर आणि ईमेल AI पासून लपवले जातात. सर्व्हरवर काहीही साठवले जात नाही.',
  myBriefs: 'माझे ब्रीफ्स (My Briefs)',
  myBriefsSub: 'फक्त या ब्राउझरमध्ये जतन. इतर कोणीही पाहू शकत नाही.',
  searchBriefsPlaceholder: 'शीर्षक किंवा मजकुराने शोधा…',
  noMatchingBriefs: 'तुमच्या शोधाशी जुळणारे ब्रीफ सापडले नाही.',
  editTitle: 'नाव बदला',
  deleteCheckAria: 'हा जतन केलेला ब्रीफ हटवा',
  deleteBtn: 'हटवा',
  methodHeading: 'मुख्य नियम: उद्धरण नाही, तर दावा नाही',
  addReplyBtn: 'क्लायंटचे उत्तर जोडा',
  addAnotherReplyBtn: 'आणखी एक उत्तर जोडा',
  checkAnotherBtn: 'दुसरा संदेश तपासा',
  checkScopeCreepBtn: 'स्कोप-क्रीप तपासा',
  navWhatChanged: 'काय बदलले',
  navBrief: 'ब्रीफ',
  navChecklist: 'चेकलिस्ट',
  navQuestions: 'प्रश्न',
  navEditCopy: 'संपादन व कॉपी',
  navClientReplied: 'क्लायंटचे उत्तर?',
  navCheckSummary: 'तपासणी सारांश',
  copyQuickLabel: 'कॉपी',
  originalMessage: 'मूळ संदेश',
  theConversation: 'संपूर्ण संवाद',
  originalChat: 'मूळ चॅट',
  unchanged: 'जसेच्या तसे',
  tipText: 'निर्णयाशी जोडण्यासाठी वरील कोणतेही शब्द निवडा. लेबलचे कारण पाहण्यासाठी हायलाइटवर क्लिक करा.',
  draftBrief: 'ड्राफ्ट ब्रीफ',
  filterAll: 'सर्व',
  filterOpen: 'अस्पष्ट व गहाळ',
  filterConfirmed: 'निश्चित',
  checklistLabel: 'चेकलिस्ट:',
  pickedByYou: 'तुम्ही निवडले.',
  pickedFromWords: 'क्लायंटच्या शब्दांतून निवडले',
  pickFromWordsBtn: 'क्लायंटच्या शब्दांतून निवडा',
  priceGroup: 'दर देण्यापूर्वी आवश्यक',
  startGroup: 'काम सुरू करण्यापूर्वी आवश्यक',
  otherPointsMsg: 'संदेशातील इतर मुद्दे',
  otherPointsConv: 'संवादातील इतर मुद्दे',
  unclearWording: 'अस्पष्ट शब्द',
  footerRule: '‘निश्चित बाकी’ चिन्हांकित बाबी अद्याप दर किंवा वेळेच्या अंदाज्यात समाविष्ट नाहीत.',
  addDetailLink: '+ स्वतः तपशील जोडा',
  whyItMatters: 'हे का महत्त्वाचे आहे',
  hideWhy: 'कारण लपवा',
  askLabel: 'विचारा:',
  nothingMsg: 'संदेशात याबद्दल काहीही नमूद नाही.',
  nothingConv: 'संवादात याबद्दल काहीही नमूद नाही.',
  nothingNotChecked: 'तपासले नाही, कारण AI पायरी चालली नाही. शब्द निवडून स्वतः जोडा.',
  removeBtn: 'काढा',
  linkItBtn: 'हो, क्लायंटने हे सांगितले: जोडा',
  deliverablesHeading: 'डिलिव्हरेबल्स चेकलिस्ट',
  toDeliver: 'तयार करून द्यायचे',
  mustNotInclude: 'समाविष्ट करायचे नाही',
  nothingDeliverYet: 'अद्याप काहीही स्पष्टपणे ठरलेले नाही. खालील प्रश्न मदत करतील.',
  nothingBuildYet: 'अद्याप बनवण्याचे काम स्पष्ट नाही.',
  questionsHeading: 'क्लायंटसाठी प्रश्न',
  questionsIntro: (selected, total) => `पाठवायचे प्रश्न निवडा. दर ठरवणारे प्रश्न आधी आहेत. ${total} पैकी ${selected} निवडले.`,
  noOpenQuestions: 'एकही प्रश्न बाकी नाही. सर्व बाबी क्लायंटच्या शब्दांत निश्चित आहेत.',
  blocksPrice: 'दर अडवतो',
  yourAssumption: 'तुमचे गृहीतक',
  vagueWordTag: 'अस्पष्ट शब्द',
  answerWanted: 'उत्तराचा प्रकार:',
  editBtn: 'संपादन',
  doneBtn: 'पूर्ण',
  undoEditBtn: 'बदल रद्द करा',
  hintsToggle: 'प्रत्येक प्रश्नासोबत कोणत्या स्वरूपात उत्तर हवे आहे (तारीख, यादी) ते जोडा. ते उत्तर सुचवत नाही.',
  editAndCopyHeading: 'संपादन व कॉपी',
  tabWhatsapp: 'WhatsApp साठी प्रश्न',
  tabEmail: 'ईमेलसाठी प्रश्न',
  tabBrief: 'ड्राफ्ट ब्रीफ',
  tabChecklist: 'डिलिव्हरेबल्स चेकलिस्ट',
  shortWhatsapp: 'WhatsApp संदेश',
  shortEmail: 'ईमेल',
  shortBrief: 'ब्रीफ',
  shortChecklist: 'चेकलिस्ट',
  copyThisText: 'हा मजकूर कॉपी करा',
  copiedLabel: '✓ कॉपी झाले',
  copySignOff: 'Sign-Off कॉपी करा',
  openInWhatsApp: 'WhatsApp मध्ये उघडा',
  printBtn: 'प्रिंट किंवा PDF सेव्ह करा',
  printDesc: 'स्वच्छ ब्रीफ शीट: क्लायंटचे संदेश, प्रत्येक निर्णयाचा स्रोत, चेकलिस्ट आणि बाकी प्रश्न.',
  editedByYou: 'तुम्ही संपादित केले.',
  resetGenerated: 'मूळ मजकुरावर रिसेट करा',
  editBeforeCopyNote: 'कॉपी करण्यापूर्वी तुम्ही हा मजकूर बदलू शकता.',
  scopeTitle: 'मिड-प्रोजेक्ट स्कोप-क्रीप तपासणी',
  scopeSub: 'प्रोजेक्ट दरम्यान क्लायंटचा नवीन संदेश पेस्ट करा. मूळ Confirmed ब्रीफबाहेरील नवीन फीचर्स किंवा पेजेस वेगळे दाखवले जातील.',
  scopePlaceholder: 'क्लायंटचा नवीन संदेश पेस्ट करा (उदा. "कृपया ब्लॉग आणि गॅलरी पेजही जोडा.")',
  scopeRunBtn: 'स्कोप-क्रीप तपासा',
  scopeNewBadge: 'New Scope Request — Outside Original Brief',
  scopeInBadge: 'मूळ ब्रीफमध्ये आधीच आहे',
  scopeRuledOutNote: 'मूळ ब्रीफमध्ये आधी नाकारले होते',
  scopeNoneFound: 'मूळ निश्चित ब्रीफबाहेरील कोणतीही नवीन मागणी आढळली नाही.',
  scopeCopyReply: 'स्कोप बदलाचे उत्तर कॉपी करा',
  replyHeadingFirst: 'क्लायंटने उत्तर दिले का?',
  replyHeadingNext: 'क्लायंटचे आणखी एक उत्तर?',
  replySub: 'उत्तर पेस्ट करा आणि हाच ब्रीफ अपडेट होईल. उत्तरात स्पष्ट झालेला मुद्दा "Client said" होईल. विसंगती असल्यास दोन्ही उत्तरे शेजारी दिसतील.',
  replyLabel: 'क्लायंटचे उत्तर',
  replyPlaceholder: 'क्लायंटने पाठवलेले उत्तर जसेच्या तसे पेस्ट करा.',
  updateBriefBtn: 'या उत्तराने ब्रीफ अपडेट करा',
  useSampleReplyBtn: 'नमुना उत्तर वापरा',
  whatChangedOne: 'उत्तरामुळे काय बदलले',
  whatChangedMany: 'प्रत्येक उत्तरामुळे काय बदलले',
  beforeReply: 'उत्तरापूर्वी',
  withReply: 'उत्तरासह',
  verdictDidNotMove: 'निर्णय बदलला नाही:',
  settlesQuestion: 'हा प्रश्न सुटला:',
  stillToAsk: 'अजून विचारायचे:',
  notAnsweredByReply: 'या उत्तरात उत्तर नाही:',
  removeReply: 'काढा',
  checkSummaryHeading: 'तपासणी सारांश',
  blockedClaimsHeading: 'ब्लॉक केलेले दावे',
  noBlockedClaims: 'एकही नाही. प्रत्येक दावा क्लायंटच्या संदेशात सापडला.',
  showRawPointers: 'रॉ पॉइंटर्स दाखवा',
  hideRawPointers: 'रॉ पॉइंटर्स लपवा',
  status: {
    confirmed: 'निश्चित',
    unclear: 'अस्पष्ट',
    missing: 'गहाळ',
    'not-checked': 'तपासले नाही',
  },
  briefStatuses: {
    'Needs Reply': 'उत्तर बाकी',
    Quoted: 'दर पाठवला',
    Won: 'मिळाले (Won)',
    Lost: 'गमावले (Lost)',
  },
  kindNames: {
    website: 'वेबसाइट',
    app: 'मोबाइल अ‍ॅप',
    brand: 'लोगो व ब्रँडिंग',
    general: 'इतर प्रोजेक्ट',
  },
  headingNames: {
    deliverables: 'डिलिव्हरेबल्स',
    features: 'फीचर्स',
    constraints: 'मर्यादा व बजेट',
    dates: 'तारखा',
    responsibilities: 'जबाबदाऱ्या',
  },
  clientSaid: 'क्लायंटने सांगितले',
  clientSaidLimit: 'क्लायंटने सांगितले (मर्यादा)',
  toBeConfirmed: 'निश्चित बाकी',
  ruledOutClient: 'क्लायंटने नाकारले',
  keywordMatch: 'कीवर्ड जुळणी, तपासले नाही',
  setAsideYou: 'तुम्ही बाजूला ठेवले',
  answeredSince: 'पूर्वीचे शब्द, नंतर उत्तर मिळाले',
  ruledOutEarlier: 'आधी नाकारले, नंतर मागितले',
  youAddedNotConfirmed: 'तुम्ही जोडले (निश्चित बाकी)',
};

const DICT: Record<Lang, UiStrings> = { en: EN, hi: HI, mr: MR };
export const ui = (lang: Lang): UiStrings => DICT[lang];

export function trVerdict(v: Verdict, lang: Lang): { headline: string; detail: string } {
  if (lang === 'en') return { headline: v.headline, detail: v.detail };
  const n = v.blockers.length;
  if (v.level === 'not-ready') {
    return lang === 'hi'
      ? {
          headline: `तैयार नहीं: कीमत देने से पहले ${n} ${n === 1 ? 'बात' : 'बातें'} तय करनी हैं`,
          detail: 'हर एक बिंदु नीचे उसके सवाल के साथ दिया है।',
        }
      : {
          headline: `तयार नाही: दर देण्यापूर्वी ${n} ${n === 1 ? 'बाब' : 'बाबी'} निश्चित करायच्या आहेत`,
          detail: 'प्रत्येक मुद्दा खाली त्याच्या प्रश्नासह दिला आहे.',
        };
  }
  if (v.level === 'price-ready') {
    const m = v.detail.match(/\d+/)?.[0] ?? '';
    return lang === 'hi'
      ? {
          headline: 'कीमत देने के लिए तैयार',
          detail: m ? `काम शुरू करने से पहले ${m} बातें तय करनी हैं।` : 'काम शुरू करने से पहले कुछ बातें तय करनी हैं।',
        }
      : {
          headline: 'दर देण्यासाठी तयार',
          detail: m ? `काम सुरू करण्यापूर्वी ${m} बाबी निश्चित करायच्या आहेत.` : 'काम सुरू करण्यापूर्वी काही बाबी निश्चित करायच्या आहेत.',
        };
  }
  return lang === 'hi'
    ? {
        headline: 'शुरू करने के लिए तैयार',
        detail: 'सूची का हर निर्णय क्लाइंट के अपने शब्दों में पक्का है।',
      }
    : {
        headline: 'काम सुरू करण्यासाठी तयार',
        detail: 'यादीतील प्रत्येक निर्णय क्लायंटच्याच शब्दांत निश्चित आहे.',
      };
}

export function trCounter(counts: Counts, lang: Lang, fallback: string): string {
  if (lang === 'en') return fallback;
  if (lang === 'hi') {
    return (
      `${counts.total} में से ${counts.confirmed} पक्के · ${counts.unclear} अस्पष्ट` +
      (counts.missing || !counts.notChecked ? ` · ${counts.missing} गायब` : '') +
      (counts.notChecked ? ` · ${counts.notChecked} जांचे नहीं` : '')
    );
  }
  return (
    `${counts.total} पैकी ${counts.confirmed} निश्चित · ${counts.unclear} अस्पष्ट` +
    (counts.missing || !counts.notChecked ? ` · ${counts.missing} गहाळ` : '') +
    (counts.notChecked ? ` · ${counts.notChecked} तपासले नाही` : '')
  );
}

interface DecisionTr {
  name: string;
  why: string;
  ask: string;
  askExact?: string;
  hint: string;
}

const DEC_HI: Record<DecisionId, DecisionTr> = {
  what: {
    name: 'क्या बनाना है',
    why: 'जब तक यह तय न हो कि क्या बनाना है, कीमत नहीं लगाई जा सकती।',
    ask: 'आपको ठीक-ठीक क्या बनवाना है?',
    hint: 'एक पंक्ति',
  },
  pages: {
    name: 'पेजेस',
    why: 'पेजेस की संख्या से डिज़ाइन और बनाने का समय तय होता है।',
    ask: 'वेबसाइट में कौन-कौन से पेज होने चाहिए?',
    askExact: 'ठीक कितने पेज और कौन-कौन से पेज?',
    hint: 'पेजों के नाम की सूची',
  },
  features: {
    name: 'फीचर्स',
    why: 'हर फीचर (फॉर्म, ऑर्डर, पेमेंट) काम और खर्च बढ़ाता है।',
    ask: 'विज़िटर वेबसाइट पर क्या-क्या कर पाएं?',
    hint: 'एक सूची',
  },
  content: {
    name: 'कंटेंट कौन देगा',
    why: 'अगर टेक्स्ट लिखना या फोटो ढूंढना आपका काम है तो उसकी अलग कीमत होगी।',
    ask: 'टेक्स्ट, फोटो और लोगो कौन देगा?',
    hint: 'आप या हम, टेक्स्ट और फोटो के लिए',
  },
  deadline: {
    name: 'समय-सीमा (Deadline)',
    why: 'जल्दी काम की कीमत ज़्यादा होती है और प्लान करने के लिए पक्की तारीख चाहिए।',
    ask: 'आपको यह किस तारीख तक लाइव चाहिए?',
    askExact: 'कौन-सी कैलेंडर तारीख तक?',
    hint: 'एक कैलेंडर तारीख',
  },
  done: {
    name: 'काम पूरा होने की शर्त',
    why: 'स्पष्ट सीमा न हो तो काम लगातार बढ़ता रहता है।',
    ask: 'क्या काम करने पर आप इसे पूरा मानेंगे?',
    hint: 'छोटी सूची',
  },
  budget: {
    name: 'बजट',
    why: 'बजट पता होने से सही विकल्प सुझाना आसान होता है।',
    ask: 'इस काम के लिए आपने कितना बजट रखा है?',
    askExact: 'पक्का बजट कितना है?',
    hint: 'एक राशि',
  },
  design: {
    name: 'डिज़ाइन संदर्भ',
    why: 'उदाहरण वेबसाइट या डिज़ाइन से लुक पर अनुमान नहीं लगाना पड़ता।',
    ask: 'क्या आप 2-3 वेबसाइट शेयर कर सकते हैं जिनका लुक आपको पसंद है?',
    hint: '2 या 3 लिंक',
  },
  revisions: {
    name: 'बदलाव (Revisions)',
    why: 'असीमित बदलाव पूरा मुनाफा खत्म कर सकते हैं।',
    ask: 'कीमत में बदलाव के कितने राउंड शामिल होने चाहिए?',
    hint: 'एक संख्या',
  },
  hosting: {
    name: 'होस्टिंग और डोमेन',
    why: 'डोमेन और होस्टिंग किसके नाम और खर्च पर होगी, यह तय होना ज़रूरी है।',
    ask: 'क्या आपके पास डोमेन और होस्टिंग पहले से है, या हम इंतज़ाम करें?',
    hint: 'दोनों के लिए हाँ या नहीं',
  },
  platforms: {
    name: 'प्लेटफ़ॉर्म',
    why: 'Android और iPhone दो अलग बिल्ड और टेस्टिंग हैं।',
    ask: 'ऐप Android पर चलना चाहिए, iPhone पर, या दोनों पर?',
    hint: 'Android, iPhone या दोनों',
  },
  accounts: {
    name: 'साइन-इन और अकाउंट्स',
    why: 'लॉगिन और अलग यूज़र रोल्स बैकएंड का काम तय करते हैं।',
    ask: 'क्या लोगों को साइन-इन करना होगा? यदि हाँ, तो कैसे (फ़ोन, ईमेल, Google)?',
    hint: 'हाँ/नहीं और तरीका',
  },
  publishing: {
    name: 'ऐप स्टोर पब्लिशिंग',
    why: 'Play Store और App Store अकाउंट और फीस किसकी होगी, यह तय होना चाहिए।',
    ask: 'ऐप Play Store और App Store पर किसके डेवलपर अकाउंट से डाला जाएगा?',
    hint: 'आपका या हमारा अकाउंट',
  },
  support: {
    name: 'लॉन्च के बाद सपोर्ट',
    why: 'लॉन्च के बाद बग फिक्स और अपडेट की सीमा तय होनी ज़रूरी है।',
    ask: 'कितने बदलाव के राउंड शामिल हैं, और क्या लॉन्च के बाद सपोर्ट चाहिए?',
    hint: 'संख्या और हाँ/नहीं',
  },
  usage: {
    name: 'कहाँ उपयोग होगा',
    why: 'दुकान के बोर्ड, पैकेजिंग और ऐप आइकन के लिए अलग फ़ाइलें लगती हैं।',
    ask: 'लोगो कहाँ-कहाँ उपयोग होगा (बोर्ड, पैकेजिंग, वेबसाइट, सोशल मीडिया)?',
    hint: 'एक सूची',
  },
  concepts: {
    name: 'डिज़ाइन विकल्पों की संख्या',
    why: 'हर शुरुआती डिज़ाइन विकल्प अलग मेहनत है।',
    ask: 'आप चुनने के लिए कितने शुरुआती डिज़ाइन विकल्प (concepts) चाहते हैं?',
    askExact: 'ठीक कितने विकल्प?',
    hint: 'एक संख्या',
  },
  rights: {
    name: 'मालिकाना हक (Rights)',
    why: 'पूरे कॉपीराइट और सोर्स फ़ाइल देने की कीमत अलग होती है।',
    ask: 'क्या अंतिम लोगो और एडिटेबल सोर्स फ़ाइलों पर पूरा हक आपका होगा?',
    hint: 'पूरा हक या उपयोग अधिकार',
  },
  nametext: {
    name: 'नाम और टैगलाइन',
    why: 'लोगो में सटीक स्पेलिंग बनती है; बाद में बदलने पर दोबारा बनाना पड़ता है।',
    ask: 'लोगो पर ठीक कौन-सा नाम और टैगलाइन (यदि हो) लिखा जाना है?',
    hint: 'सटीक स्पेलिंग',
  },
  formats: {
    name: 'फ़ाइल फ़ॉर्मेट',
    why: 'प्रिंट के लिए वेक्टर (SVG, PDF) और स्क्रीन के लिए PNG चाहिए होता है।',
    ask: 'आपको कौन-कौन से फ़ाइल फ़ॉर्मेट चाहिए (PNG, SVG, PDF, सोर्स फ़ाइल)?',
    hint: 'फ़ॉर्मेट की सूची',
  },
};

const DEC_MR: Record<DecisionId, DecisionTr> = {
  what: {
    name: 'काय बनवायचे आहे',
    why: 'काय बनवायचे आहे हे ठरल्याशिवाय दर ठरवता येत नाही.',
    ask: 'तुम्हाला नेमके काय बनवून हवे आहे?',
    hint: 'एक ओळ',
  },
  pages: {
    name: 'पेजेस',
    why: 'पेजेसच्या संख्येवरून डिझाइन आणि कामाचा वेळ ठरतो.',
    ask: 'वेबसाइटवर कोणती पेजेस असावीत?',
    askExact: 'नेमकी किती आणि कोणती पेजेस?',
    hint: 'पेजेसच्या नावांची यादी',
  },
  features: {
    name: 'फीचर्स',
    why: 'प्रत्येक फीचर (फॉर्म, ऑर्डर, पेमेंट) काम आणि खर्च वाढवते.',
    ask: 'वेबसाइटवर येणारे लोक काय-काय करू शकतील?',
    hint: 'एक यादी',
  },
  content: {
    name: 'मजकूर व फोटो कोण देणार',
    why: 'मजकूर लिहावा किंवा फोटो शोधावे लागले तर त्याचे काम वाढते.',
    ask: 'मजकूर, फोटो आणि लोगो कोण देणार?',
    hint: 'तुम्ही किंवा मी',
  },
  deadline: {
    name: 'मुदत (Deadline)',
    why: 'घाईच्या कामाचा दर जास्त असतो आणि नियोजनासाठी पक्की तारीख लागते.',
    ask: 'तुम्हाला हे कोणत्या तारखेपर्यंत लाइव्ह हवे आहे?',
    askExact: 'कोणती कॅलेंडर तारीख?',
    hint: 'एक कॅलेंडर तारीख',
  },
  done: {
    name: 'काम पूर्ण होण्याची अट',
    why: 'स्पष्ट मर्यादा नसल्यास काम वाढत राहते.',
    ask: 'काय पूर्ण झाल्यावर तुम्ही काम झाले असे मानता?',
    hint: 'लहान यादी',
  },
  budget: {
    name: 'बजेट',
    why: 'बजेट माहीत असल्यास योग्य पर्याय सुचवता येतो.',
    ask: 'या कामासाठी तुमचे बजेट किती आहे?',
    askExact: 'नेमके बजेट किती आहे?',
    hint: 'एक रक्कम',
  },
  design: {
    name: 'डिझाइन संदर्भ',
    why: 'उदाहरणामुळे डिझाइनबद्दल अंदाज बांधावा लागत नाही.',
    ask: 'तुम्हाला आवडणाऱ्या २-३ वेबसाइट्सच्या लिंक्स शेअर करू शकता का?',
    hint: '२ किंवा ३ लिंक्स',
  },
  revisions: {
    name: 'बदल (Revisions)',
    why: 'अमर्याद बदलांमुळे पूर्ण नफा जाऊ शकतो.',
    ask: 'दरात बदलांच्या किती फेऱ्या समाविष्ट असाव्यात?',
    hint: 'एक संख्या',
  },
  hosting: {
    name: 'होस्टिंग आणि डोमेन',
    why: 'डोमेन आणि होस्टिंग कोणी घ्यायचे हे ठरवावे लागते.',
    ask: 'तुमच्याकडे डोमेन आणि होस्टिंग आधीच आहे का, की मी व्यवस्था करू?',
    hint: 'दोन्हीसाठी हो किंवा नाही',
  },
  platforms: {
    name: 'प्लॅटफॉर्म',
    why: 'Android आणि iPhone साठी दोन वेगळे बिल्ड लागतात.',
    ask: 'अ‍ॅप Android वर चालायला हवे, iPhone वर, की दोन्हीवर?',
    hint: 'Android, iPhone किंवा दोन्ही',
  },
  accounts: {
    name: 'साइन-इन आणि खाती',
    why: 'लॉगिन आणि वापरकर्त्यांचे प्रकार ठरवतात की मागे किती काम करायचे.',
    ask: 'लोकांना साइन-इन करावे लागेल का? असल्यास कसे (फोन, ईमेल, Google)?',
    hint: 'हो/नाही आणि पद्धत',
  },
  publishing: {
    name: 'अ‍ॅप स्टोअर पब्लिशिंग',
    why: 'Play Store व App Store खाती कोणाची असतील हे आधी ठरायला हवे.',
    ask: 'अ‍ॅप Play Store व App Store वर कोणाच्या डेव्हलपर खात्यावरून टाकायचे?',
    hint: 'तुमचे किंवा माझे खाते',
  },
  support: {
    name: 'लॉन्चनंतरचा सपोर्ट',
    why: 'लॉन्चनंतरचे बदल आणि सपोर्ट याची मर्यादा स्पष्ट असावी.',
    ask: 'किती बदलांच्या फेऱ्या समाविष्ट आहेत आणि लॉन्चनंतर सपोर्ट हवा का?',
    hint: 'संख्या आणि हो/नाही',
  },
  usage: {
    name: 'कुठे वापरणार',
    why: 'बोर्ड, पॅकेजिंग आणि अ‍ॅप आयकॉनसाठी वेगवेगळ्या आवृत्त्या लागतात.',
    ask: 'लोगो कुठे-कुठे वापरला जाईल (बोर्ड, पॅकेजिंग, वेबसाइट, सोशल मीडिया)?',
    hint: 'एक यादी',
  },
  concepts: {
    name: 'डिझाइन पर्यायांची संख्या',
    why: 'प्रत्येक नवीन डिझाइन पर्याय वेगळे काम असते.',
    ask: 'निवडण्यासाठी किती सुरुवातीचे डिझाइन पर्याय (concepts) हवे आहेत?',
    askExact: 'नेमके किती पर्याय?',
    hint: 'एक संख्या',
  },
  rights: {
    name: 'मालकी हक्क (Rights)',
    why: 'पूर्ण मालकी आणि सोर्स फाइल्स देण्याचा दर वेगळा असतो.',
    ask: 'अंतिम लोगो आणि एडिटेबल सोर्स फाइल्सची पूर्ण मालकी तुमची असेल का?',
    hint: 'पूर्ण मालकी किंवा वापर हक्क',
  },
  nametext: {
    name: 'नाव आणि टॅगलाइन',
    why: 'लोगोमध्ये अचूक स्पेलिंग काढले जाते; नंतर बदलल्यास पुन्हा करावे लागते.',
    ask: 'लोगोवर नेमके कोणते नाव आणि टॅगलाइन (असल्यास) लिहायची आहे?',
    hint: 'अचूक स्पेलिंग',
  },
  formats: {
    name: 'फाइल फॉरमॅट्स',
    why: 'प्रिंटसाठी वेक्टर (SVG, PDF) आणि स्क्रीनसाठी PNG लागते.',
    ask: 'तुम्हाला कोणते फाइल फॉरमॅट्स हवे आहेत (PNG, SVG, PDF, सोर्स फाइल)?',
    hint: 'फॉरमॅट्सची यादी',
  },
};

export function trDecision(id: DecisionId, kind: ChecklistKind, lang: Lang): DecisionTr {
  if (lang === 'en') return infoFor(id, kind);
  return lang === 'hi' ? DEC_HI[id] : DEC_MR[id];
}

/**
 * Translate a generated Question into the freelancer's chosen UI language while keeping
 * every quoted client phrase 100% verbatim and untranslated.
 */
export function trQuestion(q: Question, lang: Lang, kind: ChecklistKind): { text: string; hint: string } {
  if (lang === 'en') return { text: q.text, hint: q.hint };
  const d = q.decision !== 'none' ? trDecision(q.decision, kind, lang) : null;
  const quotes = [...q.text.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const q1 = quotes[0] ? `"${quotes[0]}"` : '';
  const q2 = quotes[1] ? `"${quotes[1]}"` : '';

  if (q.kind === 'missing' && d) {
    return { text: d.ask, hint: d.hint };
  }
  if (q.kind === 'assumed') {
    const detail = q.text.replace(/^I've assumed\s+/i, '').replace(/\.\s*Is that right\?$/i, '');
    return lang === 'hi'
      ? { text: `मैंने मान लिया है: ${detail}। क्या यह सही है?`, hint: 'हाँ या नहीं' }
      : { text: `मी असे गृहीत धरले आहे: ${detail}. हे बरोबर आहे का?`, hint: 'हो किंवा नाही' };
  }
  if (q.kind === 'wording') {
    return lang === 'hi'
      ? { text: `आपने ${q1} लिखा है। इस प्रोजेक्ट के लिए इसका ठीक मतलब क्या है?`, hint: 'एक-दो पंक्तियाँ' }
      : { text: `तुम्ही ${q1} लिहिले आहे. या प्रोजेक्टसाठी याचा नेमका अर्थ काय?`, hint: 'एक-दोन ओळी' };
  }
  if (q.id.endsWith(':conflict')) {
    if (quotes.length >= 2) {
      return lang === 'hi'
        ? { text: `आपके संदेश में दो बातें आई हैं: ${q1} और ${q2}। इनमें से किसे मानकर आगे बढ़ें?`, hint: 'दोनों में से एक' }
        : { text: `तुमच्या संदेशात दोन बाबी आल्या आहेत: ${q1} आणि ${q2}. यापैकी कोणती ग्राह्य धरावी?`, hint: 'दोघांपैकी एक' };
    }
    return lang === 'hi'
      ? { text: `इस विषय पर एक से अधिक उत्तर मिले हैं${q1 ? ` (${q1})` : ''}। किसे पक्का मानें?`, hint: 'एक स्पष्ट उत्तर' }
      : { text: `या मुद्यावर एकापेक्षा जास्त उत्तरे आली आहेत${q1 ? ` (${q1})` : ''}. कोणते पक्के समजावे?`, hint: 'एक स्पष्ट उत्तर' };
  }
  if (q.id.endsWith(':partial')) {
    return lang === 'hi'
      ? { text: `आपने ${q1} कहा है। ${d ? d.ask : ''}`.trim(), hint: d?.hint ?? 'आप या हम' }
      : { text: `तुम्ही ${q1} सांगितले आहे. ${d ? d.ask : ''}`.trim(), hint: d?.hint ?? 'तुम्ही किंवा मी' };
  }
  if (q1 && d) {
    return lang === 'hi'
      ? { text: `आपने ${q1} लिखा है। ${d.askExact ?? d.ask}`, hint: d.hint }
      : { text: `तुम्ही ${q1} लिहिले आहे. ${d.askExact ?? d.ask}`, hint: d.hint };
  }
  return d ? { text: d.ask, hint: d.hint } : { text: q.text, hint: q.hint };
}

export function trReason(check: 0 | 2 | 3 | 4 | 5, kind: ReasonKind, word: string, fallback: string, lang: Lang): string {
  if (lang === 'en') return fallback;
  const w = word ? `"${word}"` : '';
  if (lang === 'hi') {
    switch (kind) {
      case 'negation':
      case 'negative':
        return `इसी वाक्य में ${w} लिखा है। जांचें कि क्लाइंट क्या मना कर रहा है।`;
      case 'vague':
        return `${w} एक अस्पष्ट शब्द है। इसे पक्का मानने से पहले स्पष्टीकरण ज़रूरी है।`;
      case 'hedge':
        return `संदेश में ${w} लिखा है, इसलिए यह अभी पक्का नहीं है।`;
      case 'deferral':
        return `क्लाइंट ने इसे टाला है (${w}), इसलिए यह अभी तय नहीं है।`;
      case 'open-list':
        return `सूची खुली छोड़ी गई है (${w}), इसलिए यह पूरी नहीं है।`;
      case 'question':
        return 'यह क्लाइंट का सवाल है, निर्णय नहीं।';
      case 'approx':
        return `${w} संख्या को अनुमानित बनाता है।`;
      case 'range':
        return `एक रेंज (${w}) दी गई है, एक पक्की संख्या नहीं।`;
      case 'relative-date':
        return `${w} इस पर निर्भर करता है कि संदेश कब भेजा गया। BriefReady कभी तारीख का अनुमान नहीं लगाता।`;
      case 'no-date':
        return 'इन शब्दों में कोई पक्की कैलेंडर तारीख नहीं है।';
      case 'no-amount':
        return 'इन शब्दों में कोई पक्की राशि नहीं है।';
      case 'conflict':
        return `एक से अधिक उत्तर दिए गए हैं (${w})। केवल क्लाइंट ही सही उत्तर चुन सकता है।`;
      case 'language':
        return 'शब्द नियम इस लिपि को पढ़ नहीं सकते, इसलिए कुछ भी अपने-आप पक्का नहीं किया गया।';
      case 'injection':
        return 'यह वाक्य AI टूल को आदेश जैसा दिखता है। इसे निर्णय नहीं माना गया।';
    }
  }
  switch (kind) {
    case 'negation':
    case 'negative':
      return `याच वाक्यात ${w} आले आहे. क्लायंट काय नाकारत आहे ते तपासा.`;
    case 'vague':
      return `${w} हा अस्पष्ट शब्द आहे. निश्चित मानण्यापूर्वी स्पष्टीकरण हवे.`;
    case 'hedge':
      return `संदेशात ${w} असे लिहिले आहे, त्यामुळे हे अद्याप पक्के नाही.`;
    case 'deferral':
      return `क्लायंटने हे पुढे ढकलले आहे (${w}), त्यामुळे अद्याप ठरलेले नाही.`;
    case 'open-list':
      return `यादी अपूर्ण ठेवली आहे (${w}).`;
    case 'question':
      return 'हा क्लायंटचा प्रश्न आहे, निर्णय नाही.';
    case 'approx':
      return `${w} मुळे हा आकडा अंदाजे ठरतो.`;
    case 'range':
      return `एक रेंज (${w}) दिली आहे, एकच नेमका आकडा नाही.`;
    case 'relative-date':
      return `${w} हे संदेश कधी पाठवला यावर अवलंबून आहे. BriefReady स्वतः तारीख मोजत नाही.`;
    case 'no-date':
      return 'या शब्दांत निश्चित कॅलेंडर तारीख नाही.';
    case 'no-amount':
      return 'या शब्दांत नेमकी रक्कम नाही.';
    case 'conflict':
      return `एकापेक्षा जास्त उत्तरे दिली आहेत (${w}). फक्त क्लायंटच कोणते बरोबर ते सांगू शकतो.`;
    case 'language':
      return 'शब्द नियम ही लिपी वाचू शकत नाहीत, त्यामुळे काहीही आपोआप निश्चित केले नाही.';
    case 'injection':
      return 'हे वाक्य AI टूलला आदेश देण्यासारखे दिसते. ते निर्णय मानले गेले नाही.';
  }
}
