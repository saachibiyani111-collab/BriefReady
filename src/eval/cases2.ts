/**
 * The second test set: 20 requests for what Round 3 added.
 *
 *   8  Hinglish messages (Hindi words in English letters)
 *   6  pasted WhatsApp chats, in the layouts WhatsApp writes on Android, on iPhone and on the web
 *   3  mobile app requests
 *   3  logo and branding requests
 *
 * They are labelled the same way as the first set, by hand and before they were run:
 *   settled - the decisions a careful freelancer would treat as settled by the client's own words;
 *   vague   - exact phrases of the client's that must never be shown as Confirmed.
 * A chat has two more labels:
 *   client  - who the client is, so the tool's own pick can be checked;
 *   other   - phrases the OTHER person wrote. Not one of them may ever be quoted.
 *
 * Honest limits, the same as for the first set and one more: these requests were written on the
 * same day as the Hinglish word lists, with the same AI assistant, so the lists and the requests
 * are not independent. One label is kept against the tool on purpose: in W4 the client changes
 * their mind ("Actually make it 8 pages"). A person reads that as the new answer; the tool shows
 * two answers and waits for a pick, so it counts as a clear detail held back.
 */
import type { EvalCase } from './cases';

export type CaseType2 = 'hinglish' | 'chat' | 'app' | 'brand';

export const TYPE_NAMES_2: Record<CaseType2, string> = {
  hinglish: 'Hinglish message',
  chat: 'Pasted WhatsApp chat',
  app: 'Mobile app request',
  brand: 'Logo and branding request',
};

export const CASES_2: EvalCase[] = [
  /* ------------------------------------------------------------ Hinglish messages */
  {
    id: 'H1',
    type: 'hinglish',
    text: 'Bhai ek website chahiye jaldi, 5 pages ka, budget kam hai.',
    settled: ['what', 'pages'],
    vague: ['jaldi', 'budget kam hai'],
  },
  {
    id: 'H2',
    type: 'hinglish',
    text:
      'Mujhe apni coaching classes ke liye website chahiye. Home, About, Courses aur Contact, total 4 pages. ' +
      'Online fees payment shayad baad mein add karenge. Content aur photos main bhej dunga. Budget 15 hazaar hai. ' +
      '10 January 2027 tak live chahiye.',
    settled: ['what', 'pages', 'content', 'budget', 'deadline'],
    vague: ['shayad baad mein'],
  },
  {
    id: 'H3',
    type: 'hinglish',
    text:
      'Hello sir, hamari kirana shop ke liye online store banana hai. Products ki list hum de denge. Delivery sirf Pune me. ' +
      'Payment me COD aur UPI dono chahiye. Blog wagairah nahi chahiye. Kitna kharcha aayega aur kitne din lagenge?',
    settled: ['what', 'features'],
    vague: [],
    note: 'The product list is only part of the content, so who provides the content is not settled. The last sentence asks the freelancer for a price and a time: it settles neither.',
  },
  {
    id: 'H4',
    type: 'hinglish',
    text:
      'Website banwani hai restaurant ke liye. Pages kitne honge abhi pata nahi, aap suggest karo. ' +
      'Online table booking ho sake to accha rahega. Design accha sa modern hona chahiye. Budget lagbhag 30-35k. ' +
      'Agle mahine ke end tak ho jaye to badhiya.',
    settled: ['what'],
    vague: ['abhi pata nahi', 'aap suggest karo', 'ho sake to', 'accha sa modern', 'lagbhag 30-35k', 'Agle mahine ke end tak'],
  },
  {
    id: 'H5',
    type: 'hinglish',
    text:
      'Website chahiye 5 pages ki. Budget 20k hai. Waise 8 pages bhi ho sakte hain agar budget me aaye to. ' +
      'Launch 15 January ko karna hai, par 10 January tak ho jaye to better.',
    settled: ['what', 'budget'],
    vague: ['8 pages bhi ho sakte hain', 'agar budget me aaye to', '10 January tak ho jaye to better'],
    note: 'Two page counts and two dates. The budget figure itself is stated once and plainly.',
  },
  {
    id: 'H6',
    type: 'hinglish',
    text:
      'Portfolio website banani hai. Sirf 3 pages: Home, Work aur Contact. Blog nahi chahiye, login bhi nahi chahiye. ' +
      'Animation mat rakho zyada. Content main dunga, photos bhi mere paas hain. Domain already hai, hosting aap dekh lo.',
    settled: ['what', 'pages', 'content'],
    vague: ['zyada', 'aap dekh lo'],
    note: 'Blog and login are ruled out, which names no feature to build. "hosting aap dekh lo" hands hosting over without saying who pays, so it still needs asking.',
  },
  {
    id: 'H7',
    type: 'hinglish',
    text:
      'Hume school ke liye website chahiye, kal tak quotation bhej do. Site Diwali se pehle live honi chahiye. ' +
      '10-12 pages honge. Budget 50 hazaar se zyada nahi.',
    settled: ['what', 'budget'],
    vague: ['Diwali se pehle', '10-12 pages'],
    note: '"Not more than 50 hazaar" is a ceiling, and a ceiling is a clear answer for a budget.',
  },
  {
    id: 'H8',
    type: 'hinglish',
    text:
      'Mujhe dental clinic ke liye 5 page ki website chahiye: Home, About, Services, Gallery aur Contact. Appointment form chahiye. ' +
      'Text aur photos hum denge. Budget 25,000 rupaye hai. 15 January 2027 tak live karni hai. 2 round changes chalenge. ' +
      'Design is site jaisa chahiye: www.smilecare.in. Domain aur hosting hamare paas hai. ' +
      'Kaam tab complete maana jayega jab appointment form se email aane lage.',
    settled: ['what', 'pages', 'features', 'content', 'deadline', 'done', 'budget', 'design', 'revisions', 'hosting'],
    vague: [],
    note: 'Clear and complete, in Hinglish. Every decision on the list is stated.',
  },

  /* ------------------------------------------------------------ pasted WhatsApp chats */
  {
    id: 'W1',
    type: 'chat',
    text:
      '14/12/26, 9:02 am - Messages and calls are end-to-end encrypted. Only people in this chat can read, listen to, or share them.\n' +
      '14/12/26, 9:02 am - Kavita Boutique: Hello, boutique ke liye website banwani hai\n' +
      '14/12/26, 9:03 am - Kavita Boutique: 4-5 pages chahiye, aur ek gallery\n' +
      '14/12/26, 9:05 am - Dev: Ji bilkul. Exactly kitne pages? Online payment bhi chahiye?\n' +
      '14/12/26, 9:07 am - Kavita Boutique: 5 pages rakhte hain\n' +
      '14/12/26, 9:07 am - Kavita Boutique: online payment nahi chahiye abhi\n' +
      '14/12/26, 9:09 am - Dev: Budget 35,000 ke aas paas aayega\n' +
      '14/12/26, 9:12 am - Kavita Boutique: itna nahi, 20k tak hi hai\n' +
      '14/12/26, 9:13 am - Kavita Boutique: photos main bhej dungi',
    settled: ['what', 'pages', 'features', 'budget'],
    vague: ['4-5 pages', 'nahi chahiye abhi'],
    client: 'Kavita Boutique',
    other: ['Budget 35,000', 'Online payment bhi chahiye'],
    note: 'An Android export. "5 pages rakhte hain" settles the earlier "4-5 pages". Only the photos are promised, so the content is not settled.',
  },
  {
    id: 'W2',
    type: 'chat',
    text:
      '[14/12/26, 11:20:05 AM] Rohan Fitness: Hi, I need a logo for my new gym, Iron Den\n' +
      '[14/12/26, 11:20:44 AM] Rohan Fitness: something bold and modern\n' +
      '[14/12/26, 11:22:10 AM] Studio Nine: Sure. How many concepts would you like to see?\n' +
      '[14/12/26, 11:23:31 AM] Rohan Fitness: 3 concepts\n' +
      '[14/12/26, 11:24:02 AM] Studio Nine: We usually give PNG only. Full rights cost extra.\n' +
      '[14/12/26, 11:26:15 AM] Rohan Fitness: I need PNG and SVG both. It is for the signboard and Instagram.\n' +
      '[14/12/26, 11:27:40 AM] Rohan Fitness: budget is 8,000 and I need it by 28 December 2026',
    settled: ['what', 'nametext', 'concepts', 'formats', 'usage', 'budget', 'deadline'],
    vague: ['bold and modern'],
    client: 'Rohan Fitness',
    other: ['PNG only', 'Full rights cost extra'],
    note: 'An iPhone export, in English, for a logo.',
  },
  {
    id: 'W3',
    type: 'chat',
    text:
      '[6:15 pm, 13/12/2026] Imran Tiffins: Tiffin service ke liye app banwana hai\n' +
      '[6:16 pm, 13/12/2026] Imran Tiffins: customer menu dekhe aur order kare, bas\n' +
      '[6:18 pm, 13/12/2026] CodeCraft: Android aur iPhone dono?\n' +
      '[6:20 pm, 13/12/2026] Imran Tiffins: pehle Android, iPhone baad mein dekhenge\n' +
      '[6:21 pm, 13/12/2026] CodeCraft: Login kaise chahiye?\n' +
      '[6:23 pm, 13/12/2026] Imran Tiffins: mobile number aur OTP se login\n' +
      '[6:25 pm, 13/12/2026] Imran Tiffins: 2 mahine me chahiye, budget 1 lakh ke around',
    settled: ['what', 'features', 'accounts'],
    vague: ['iPhone baad mein dekhenge', '2 mahine me', '1 lakh ke around'],
    client: 'Imran Tiffins',
    other: ['Android aur iPhone dono', 'Login kaise chahiye'],
    note: 'Copied from WhatsApp Web, in Hinglish, for an app. Android is wanted, the iPhone is put off, so the platforms are not settled.',
  },
  {
    id: 'W4',
    type: 'chat',
    text:
      '[14/12, 4:05 pm] Sneha Yoga: Hi, need a website for my yoga studio. 5 pages.\n' +
      '[14/12, 4:06 pm] Sneha Yoga: Budget is 25,000\n' +
      '[14/12, 4:10 pm] Web Wala: Noted. Blog bhi chahiye?\n' +
      '[14/12, 4:15 pm] Sneha Yoga: no blog\n' +
      '[14/12, 4:40 pm] Sneha Yoga: Actually make it 8 pages\n' +
      '[14/12, 4:41 pm] Sneha Yoga: and partner says budget 40,000 is fine',
    settled: ['what', 'pages'],
    vague: [],
    client: 'Sneha Yoga',
    other: ['Blog bhi chahiye'],
    note: 'Messages copied on a phone. The client changes the page count ("Actually make it 8 pages"): a person reads 8 as the answer. The tool shows 5 and 8 as two answers and waits for a pick, so this label counts against it on purpose. The two budgets are a real open question.',
  },
  {
    id: 'W5',
    type: 'chat',
    text:
      '[13/12/26, 8:01:10 PM] Neha (Bloom Florist): We want an app for flower delivery in Pune\n' +
      '[13/12/26, 8:01:55 PM] Neha (Bloom Florist): Android and iPhone both\n' +
      '[13/12/26, 8:03:20 PM] Arjun Dev: Got it. Should customers sign in?\n' +
      '[13/12/26, 8:04:02 PM] Neha (Bloom Florist): yes, sign in with Google\n' +
      '[13/12/26, 8:05:30 PM] Arjun Dev: I can publish it from my developer account for 5,000 extra\n' +
      '[13/12/26, 8:07:12 PM] Neha (Bloom Florist): no, publish from our own accounts\n' +
      '[13/12/26, 8:08:45 PM] Neha (Bloom Florist): maybe add a loyalty program later\n' +
      "[13/12/26, 8:09:30 PM] Neha (Bloom Florist): budget around 2 lakh, launch before Valentine's Day",
    settled: ['what', 'platforms', 'accounts', 'publishing'],
    vague: ['maybe add a loyalty program later', 'around 2 lakh', "before Valentine's Day"],
    client: 'Neha (Bloom Florist)',
    other: ['from my developer account', '5,000 extra'],
    note: 'An iPhone export, in English, for an app. The "no" in "no, publish from our own accounts" turns down the other person\'s offer; what the client wants is stated.',
  },
  {
    id: 'W6',
    type: 'chat',
    text:
      '12/12/26, 3:30 pm - Pixel Studio: Namaste! Aapne website ke liye enquiry ki thi. Batayein kya chahiye, hum 5 page ki website 15,000 me bana dete hain, 7 din me delivery.\n' +
      '12/12/26, 3:42 pm - Dr Mehta Clinic: Ji, clinic ke liye website chahiye\n' +
      '12/12/26, 3:43 pm - Dr Mehta Clinic: appointment booking honi chahiye\n' +
      '12/12/26, 3:44 pm - Pixel Studio: Zaroor. Content aap denge ya hum likhein?\n' +
      '12/12/26, 3:50 pm - Dr Mehta Clinic: content aap likh do, photos hum denge\n' +
      '12/12/26, 3:52 pm - Dr Mehta Clinic: budget aur pages baad me batata hu',
    settled: ['what', 'features', 'content'],
    vague: ['baad me batata hu'],
    client: 'Dr Mehta Clinic',
    other: ['5 page ki website', '15,000', '7 din me'],
    note: 'The other person writes first, writes the most, and names a page count, a price and a time. None of that is the client\'s: pages, budget and deadline must not be confirmed from it.',
  },

  /* ------------------------------------------------------------ mobile app requests */
  {
    id: 'P1',
    type: 'app',
    text:
      'We need an Android app for our salon to book appointments. Customers log in with their phone number. ' +
      'We will upload it to the Play Store ourselves. Budget is 80,000. We need it by 15 February 2027.',
    settled: ['what', 'platforms', 'features', 'accounts', 'publishing', 'budget', 'deadline'],
    vague: [],
  },
  {
    id: 'P2',
    type: 'app',
    text: 'Need an app like Zomato for my restaurant, for both phones probably. Should have all the usual features. Launch soon, budget is flexible.',
    settled: ['what'],
    vague: ['like Zomato', 'probably', 'all the usual features', 'soon', 'flexible'],
  },
  {
    id: 'P3',
    type: 'app',
    text:
      'I want a fitness app for iPhone and Android. Sign in with email or maybe Google, not decided. ' +
      'I will publish it from my developer account but you have to manage the Play Store listing. ' +
      'Support for 6 months after launch should be included. Budget 3 lakh. Delivery in 3 months.',
    settled: ['what', 'platforms', 'publishing', 'support', 'budget'],
    vague: ['maybe Google', 'not decided', 'in 3 months'],
  },

  /* ------------------------------------------------------------ logo and branding requests */
  {
    id: 'L1',
    type: 'brand',
    text:
      'Need a logo for my bakery, Sweet Crumbs. 3 concepts please, 2 rounds of changes. Final files in PNG, SVG and PDF. ' +
      'It will be used on boxes and the shop sign. I want full ownership of the logo with source files. Budget is 6,000. ' +
      'Needed by 5 January 2027.',
    settled: ['what', 'nametext', 'concepts', 'revisions', 'formats', 'usage', 'rights', 'budget', 'deadline'],
    vague: [],
  },
  {
    id: 'L2',
    type: 'brand',
    text: 'Logo chahiye mere startup ke liye, kuch hatke aur premium sa. 2-3 options dikha dena. Files sab formats me de dena. Jaldi chahiye, budget tight hai.',
    settled: ['what'],
    vague: ['kuch hatke', 'premium sa', '2-3 options', 'sab formats', 'Jaldi', 'budget tight hai'],
    note: 'A logo request in Hinglish.',
  },
  {
    id: 'L3',
    type: 'brand',
    text:
      'We are rebranding our cafe. Need a new logo and a colour palette. Show us 4 concepts. Actually 2 concepts are enough if they are good. ' +
      'We already have the name: Brew Lane. Use it on cups, menu and Instagram. Who owns the copyright, you or us? Deadline is end of this month.',
    settled: ['what', 'nametext', 'usage'],
    vague: ['2 concepts are enough if they are good', 'Who owns the copyright, you or us?', 'end of this month'],
  },
];
