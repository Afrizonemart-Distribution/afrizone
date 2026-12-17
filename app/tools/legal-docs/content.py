# Content for the Part Time public documents. Each doc: slug, title, summary, sections [(heading, [paragraph HTML or ("ul",[items])])]
VERSION = "1.1"
DATE = "14 December 2026"
CONTACT = '<a href="mailto:support@afrizonemart.com">support@afrizonemart.com</a>'

DOCS = []

DOCS.append(dict(slug="how-it-works", title="How Part Time works", kind="Guide",
summary="What AZM Part Time is, who it's for, and what happens from sign-up to getting paid.",
sections=[
("What Part Time is", [
 "AZM Part Time is AfriZoneMart's app for paid, short pieces of work near where you live. We post tasks; verified Partimers apply, do the work, show it's done and get paid to their bank.",
 "Every task is posted by the AfriZoneMart team. You'll see the pay, the place, the date and exactly what's needed before you apply.",
]),
("Who can join", [
 "Anyone aged 18 or over who lives in Nigeria, has a smartphone, a valid government ID, a National Identification Number (NIN) and a bank account in their own name.",
 "Students are welcome. Pick Student tasks when you sign up and upload your admission letter or any other proof that you're enrolled.",
]),
("1. Create your account", [
 "Download the app (or sign up on the web) and create an account with your name, email, a password, your country and city. We email you a code to confirm the address. Then, in the app, you verify your phone number with a text code, add your NIN, a photo of your ID, a selfie and your CV, and choose the kinds of work you like. You'll be asked to accept our Terms, Privacy Policy and Payment Terms when you sign up.",
 "You can look around straight away. Your profile will say <b>Not verified</b> until you finish the identity check.",
]),
("2. Verify your identity", [
 "Before you can take paid work, you complete the identity check from the Verification section of the app:",
 ("ul", ["your date of birth and 11-digit NIN",
         "a photo of one ID: NIN slip or card, voter's card, driver's licence or international passport",
         "a selfie, so we can see the ID is yours",
         "your CV (everyone)",
         "proof of enrolment if you chose Student tasks, such as an admission letter or school ID"]),
 "Our team reviews what you send. When everything checks out, your account shows <b>Verified</b>. If something needs another look, we'll tell you what in the app. See <a href=\"/legal/identity\">Identity checks</a> for the details.",
]),
("3. Find and take tasks", [
 "Tasks in your state are shown first. Some need a particular document or skill; the task says so. Apply, and we'll let you know in the app if you're accepted.",
 "Kinds of work include sourcing customer orders in your state, promos and field work, product and shelf photos, remote data work, student tasks and skilled trade jobs.",
]),
("4. Show it's done", [
 "Hand in what the task asks for: usually photos, sometimes a receipt or a delivery photo. Some tasks ask you to clock in and out on site; the app uses your location at those moments only.",
]),
("5. Get paid", [
 "We check your hand-in. Once it's approved, your pay (after 5% withholding tax) goes into your Part Time wallet, and you can withdraw it to your bank. Every step shows in the app. See <a href=\"/legal/payments\">Payment terms</a>.",
]),
("Levels and ratings", [
 "After each task we rate the work. Good ratings move you up from Start to Silver to Gold, and higher levels hear about new tasks first.",
]),
("Need help?", [
 "Use the Help screen in the app, or email " + CONTACT + ".",
]),
]))

DOCS.append(dict(slug="terms", title="Terms of Service", kind="Agreement",
summary="The agreement between you and AfriZoneMart when you create a Part Time account and take on tasks.",
sections=[
("1. Who we are", [
 "AZM Part Time (\"Part Time\") is run by AfriZoneMart (\"we\", \"us\"). These Terms, together with our <a href=\"/legal/privacy\">Privacy Policy</a>, <a href=\"/legal/payments\">Payment Terms</a>, <a href=\"/legal/conduct\">Code of Conduct</a> and, for sourcing tasks, our <a href=\"/legal/sourcing\">Sourcing Terms</a>, make up the agreement between us. You accept them by ticking the box when you create your account.",
]),
("2. Who can use Part Time", [
 ("ul", ["You must be at least 18 years old.",
         "You must live in Nigeria (or another country we have switched on) and be allowed to work there.",
         "You may hold only one account, in your own name, with true details.",
         "You must not have had a Part Time account closed by us for misconduct."]),
]),
("3. Your account", [
 "You can create an account and look around without verifying your identity. Your account shows <b>Not verified</b> until you complete the identity check, and you cannot be accepted for paid tasks or withdraw money until we have verified you.",
 "Keep your password, one-time codes and phone safe. Don't share your account. Tell us at once if you think someone else has used it. You're responsible for what happens on your account.",
]),
("4. Identity verification", [
 "To verify you we ask for your date of birth, your NIN, a photo of one government ID, a selfie, your CV and, for student work, proof of enrolment. We may check your NIN with the National Identity Management Commission (NIMC) through a verification partner. You agree that the information you give is true and belongs to you. See <a href=\"/legal/identity\">Identity checks</a>.",
 "We may refuse or withdraw verification if documents don't match, look altered, or belong to someone else.",
]),
("5. You are an independent Partimer", [
 "When you do a task you work for yourself as an independent contractor. You are not our employee, agent or partner, and nothing in these Terms creates employment. You decide which tasks to apply for and when you're available. You're responsible for your own transport, phone and data unless a task says otherwise.",
]),
("6. Tasks", [
 "Tasks are posted by us. Each one states what's needed, where, when and the pay. We decide who is accepted for a task; applying doesn't guarantee a place.",
 "Once accepted, you agree to do the task as described, on time, and to hand in honest proof. If you can't make it, withdraw in the app as early as you can. Repeated no-shows may lower your level or lead to suspension.",
 "Some tasks ask you to clock in and out on site. The app records your location at those moments to confirm you were there.",
 "Some tasks are marked <i>Track route</i>. On those, the app records your route from when you tap Start task until you tap Finish, so we can check the trip and the time it took. It does not change what you are paid by itself, and nothing is recorded before Start or after Finish. You agree to this when you start such a task.",
]),
("7. Pay", [
 "How you earn, when you're paid, the tax we withhold and how withdrawals work are set out in our <a href=\"/legal/payments\">Payment Terms</a>.",
]),
("8. Photos and work you hand in", [
 "Photos, notes and other material you hand in for a task are made for AfriZoneMart. You give us a free, permanent, worldwide licence to use them for our business, for example in product listings and reports. Don't include people's faces or private information unless the task asks you to and they agree.",
]),
("9. Conduct", [
 "You agree to follow our <a href=\"/legal/conduct\">Code of Conduct</a>. In short: be honest, be safe, respect customers and other Partimers, and never use customer details for anything but the task.",
]),
("10. Suspension and closing your account", [
 "We may pause or close your account, cancel a task or hold a payment while we look into it if we reasonably believe you have broken these Terms, given false information, committed fraud or put someone at risk. Where we can, we'll tell you why and let you respond.",
 "You can close your account at any time by contacting us. Money already approved in your wallet will still be paid out, less anything you owe us.",
]),
("11. Disputes with us", [
 "If you disagree with a decision about a task, a hand-in, a rating or a payment, raise a dispute in the app. We will review it and reply. If we can't settle it that way, these Terms are governed by the laws of the Federal Republic of Nigeria and the Nigerian courts will decide.",
]),
("12. Our responsibility", [
 "We work hard to keep Part Time available and your payments accurate, but we can't promise the app will always be available, that tasks will always be on offer, or that third parties such as banks will never be late. As far as the law allows, we are not liable for indirect losses or for losses caused by things outside our reasonable control. Nothing in these Terms limits rights you have under Nigerian consumer or data protection law.",
]),
("13. Changes", [
 "We may update these Terms. If a change matters, we'll tell you in the app or by email before it takes effect, and we may ask you to accept the new version before you take more tasks. The version and date are at the top of this page.",
]),
("14. Contact", [
 "Questions about these Terms? Email " + CONTACT + ".",
]),
]))

DOCS.append(dict(slug="privacy", title="Privacy Policy", kind="Policy",
summary="What personal data Part Time collects, why, who we share it with, how long we keep it and your rights under the Nigeria Data Protection Act 2023.",
sections=[
("1. Who is responsible", [
 "AfriZoneMart is the data controller for personal data processed through AZM Part Time. We follow the Nigeria Data Protection Act 2023 (NDPA) and the rules of the Nigeria Data Protection Commission (NDPC). Contact our data protection team at " + CONTACT + ".",
]),
("2. What we collect", [
 ("ul", ["<b>Account details:</b> name, email, password (stored only as a one-way hash), country, city, home state, phone number, and the kinds of work you choose. We send a code to your email and a text to your phone to confirm they are yours.",
         "<b>Identity check:</b> date of birth, NIN, a photo of your ID, a selfie, and the result of the check.",
         "<b>Work profile:</b> your CV, work history, education, skills, proof of enrolment and other documents you upload.",
         "<b>Task activity:</b> applications, hand-in photos, receipts, ratings, disputes, and your location when you clock in or out of a task.",
         "<b>Your route on tasks that record one:</b> on a task marked <i>Track route</i>, your location every 30 seconds or so from when you tap Start task until you tap Finish, even with your phone locked. Nothing is recorded outside that. Admins can watch it while the task runs and replay it afterwards; you can see your own. Route points are deleted after 90 days; the trip's time and distance stay with the task.",
         "<b>Payments:</b> bank account name and number, wallet balance, withdrawals, tax withheld, and a selfie for larger withdrawals.",
         "<b>Device and usage:</b> push-notification token, app version, sign-in times and security logs.",
         "<b>Customer details on sourcing tasks:</b> the name, phone number and address needed to deliver an order (these are the customer's data, shown only to the Partimer doing the task)."]),
]),
("3. Why we use it, and on what legal basis", [
 ("ul", ["To create and run your account and match you with tasks: <i>performance of our contract with you</i>.",
         "To verify your identity, prevent fraud and keep people safe: <i>legitimate interests</i> and, for your NIN check, <i>your consent</i>.",
         "To pay you and withhold and remit tax: <i>legal obligation</i> and <i>contract</i>.",
         "To send you updates about tasks, payments and your account: <i>contract</i>. Marketing messages only with your consent, and you can opt out at any time.",
         "To handle disputes and keep records: <i>legitimate interests</i> and <i>legal obligation</i>."]),
]),
("4. Who we share it with", [
 ("ul", ["<b>Identity verification partners</b> (for example Smile ID) and NIMC, to check your ID and NIN.",
         "<b>Payments:</b> AfriZoneMart's payment provider (Squad) and your bank, to send withdrawals.",
         "<b>Service providers</b> who host our systems and send our emails, texts and notifications, under contracts that protect your data.",
         "<b>Sign-in providers</b> such as Google or your AfriZone account, if you choose to sign in with them.",
         "<b>Authorities</b> such as tax authorities or the police, when the law requires it."]),
 "If you choose to share your work profile link, anyone with the link can see what's on it. We never sell your personal data.",
]),
("5. Transfers outside Nigeria", [
 "Some of our providers store data outside Nigeria. When that happens we rely on the safeguards the NDPA allows, such as adequacy decisions or contractual protections.",
]),
("6. How long we keep it", [
 "We keep your account data while your account is open. After it closes we keep what the law requires, such as payment and tax records (generally six years), and records we need for an open dispute or fraud case. Everything else is deleted or anonymised.",
]),
("7. Your rights", [
 "Under the NDPA you can ask to see the data we hold about you, correct it, delete it, restrict or object to how we use it, get a copy to take elsewhere, and withdraw consent at any time (this won't affect what we did before). Email " + CONTACT + ". We'll reply within the time the law allows. If you're not happy with our answer, you can complain to the Nigeria Data Protection Commission.",
]),
("8. Security", [
 "We use encrypted connections, access controls so only the staff who need it can see identity documents, and logs of who viewed what. No system is perfectly secure; if a breach puts you at risk, we'll tell you and the NDPC as the law requires.",
]),
("9. Children", [
 "Part Time is only for people aged 18 and over. We don't knowingly collect data from anyone younger; if we learn we have, we delete it.",
]),
("10. Changes", [
 "We'll tell you in the app before a significant change to this policy takes effect. The version and date are at the top of this page.",
]),
]))

DOCS.append(dict(slug="payments", title="Payment Terms", kind="Terms",
summary="How you earn on Part Time, the tax we withhold, your wallet, and how withdrawals to your bank work.",
sections=[
("1. Know the pay before you start", [
 "Every task shows its pay before you apply: a fixed amount, an hourly rate, or a rate per item (for example per photo). The task also says what proof you need to hand in.",
]),
("2. When you've earned it", [
 "You earn the pay once your hand-in (or timesheet, for hourly work) is approved by our team. If part of the work is missing or doesn't meet what the task asked for, we may approve part of it, ask you to redo it, or decline it, and we'll tell you why.",
]),
("3. Tax", [
 "By law we deduct 5% withholding tax (WHT) from your gross earnings and pay it to the tax authority on your behalf. Your wallet always shows the amount after tax. You're responsible for any other tax on your income.",
]),
("4. Your wallet", [
 "Approved pay goes into your Part Time wallet. The app shows what is pending, what is available to withdraw and what you've already withdrawn.",
]),
("5. Withdrawing to your bank", [
 ("ul", ["You can withdraw to a Nigerian bank account in your own name. The name on the account must match your verified name.",
         "The minimum withdrawal is ₦5,000.",
         "Each withdrawal is checked and approved by our team before it is sent. Larger withdrawals also ask for a fresh selfie.",
         "Payments are sent through AfriZoneMart's payment provider. Most arrive within 3 business days of approval; your bank may take longer.",
         "You need a verified account to withdraw."]),
]),
("6. Mistakes, holds and paying back", [
 "If we pay you by mistake, or pay for work later found to be false or not done, we may take that amount from your wallet or ask you to pay it back. We may hold a payment while we look into suspected fraud or a dispute, and we'll tell you when we do.",
]),
("7. Sourcing purchases", [
 "On sourcing tasks you may buy goods for a customer. How the purchase is paid for, and what receipts you need, is stated on each task. Purchase money is not earnings and is not taxed as your pay. See <a href=\"/legal/sourcing\">Sourcing Terms</a>.",
]),
("8. Referral bonuses", [
 "If we run a referral programme, the bonus amount and conditions are shown in the app. Bonuses are paid into your wallet once the conditions are met, after tax.",
]),
("9. Questions and disputes", [
 "If a payment looks wrong, raise a dispute in the app or email " + CONTACT + " with the task name and date.",
]),
]))

DOCS.append(dict(slug="conduct", title="Code of Conduct", kind="Rules",
summary="How every Partimer is expected to behave, so customers, stores and other Partimers can trust Part Time.",
sections=[
("Be honest", [
 ("ul", ["Hand in only real proof of work you did yourself, on the day and at the place the task asks.",
         "Never edit, reuse or borrow photos, receipts or documents.",
         "Use one account, in your own name. Don't let anyone else work on your account."]),
]),
("Respect people and their privacy", [
 ("ul", ["Be polite to customers, store staff and other Partimers.",
         "Use customer names, numbers and addresses only to complete the task, and never keep, share or contact them afterwards.",
         "Don't photograph people's faces, homes or screens unless the task asks for it and they agree."]),
]),
("Stay safe", [
 ("ul", ["Never put yourself at risk to finish a task. If a place feels unsafe, leave and tell us.",
         "Follow traffic laws and any safety rules at the place you're working.",
         "No harassment, discrimination, threats or violence, ever."]),
]),
("Represent AfriZoneMart well", [
 ("ul", ["Don't ask customers or stores for tips, extra money or gifts.",
         "Don't make promises on our behalf that the task doesn't cover.",
         "Turn up when you've said you will. If you can't, withdraw in the app early."]),
]),
("What happens if the rules are broken", [
 "Depending on how serious it is, we may give a warning, lower your level, hold or reverse payment for the task, or suspend or close your account. Fraud and anything that puts people at risk may be reported to the authorities.",
 "To report a concern about a Partimer or a task, use the Help screen in the app or email " + CONTACT + ".",
]),
]))

DOCS.append(dict(slug="sourcing", title="Sourcing Terms", kind="Terms",
summary="Extra rules for sourcing tasks, where you find a customer's order in your state, buy it and deliver it.",
sections=[
("What a sourcing task is", [
 "When a customer in your state orders something AfriZoneMart doesn't have nearby, we may post a sourcing task. The order invoice is attached to the task. You find the items near you, buy them and deliver them to the customer.",
]),
("Buying the items", [
 ("ul", ["Buy exactly what's on the invoice: the same product, brand, size and quantity.",
         "If an item isn't available, or costs more than the task allows, ask us in the app before you buy a substitute or spend more.",
         "Each task states how the purchase is paid for. Don't spend your own money unless the task says it will be refunded and how.",
         "Get a receipt for every purchase and hand it in with the task.",
         "No mark-ups, commissions or side deals with sellers."]),
]),
("Looking after the goods", [
 "From the moment you buy them until the customer has them, keep the goods clean, dry and safe. Check them against the invoice before you hand them over.",
]),
("Your route is recorded", [
 "Sourcing tasks usually have <i>Track route</i> on. From the moment you tap Start task until you tap Finish, the app records where you go, even with your phone locked; a notification shows while it is recording. Admins use it to see the trip happened and how long it took. When you tap Finish, say honestly whether you got everything, some items or nothing.",
 "Don't use apps that fake your location. The app can tell, and trips that use one are flagged.",
]),
("Delivering", [
 ("ul", ["Deliver to the customer named on the task, at the address and time agreed.",
         "Take the delivery photo the task asks for.",
         "Use the customer's details only for this delivery, and delete any copies afterwards.",
         "If you can't reach the customer, contact us. Don't leave the goods with anyone else unless we say so."]),
]),
("If something goes wrong", [
 "Tell us at once in the app if goods are lost, damaged or rejected by the customer. If goods are lost or damaged through carelessness, or a purchase can't be backed by a receipt, we may deduct the cost from what we owe you.",
]),
]))

DOCS.append(dict(slug="identity", title="Identity checks", kind="Policy",
summary="Why we verify every Partimer, what we ask for, how your NIN is checked and what each account status means.",
sections=[
("Why we check", [
 "Partimers handle customers' orders and visit stores and homes. Checking every Partimer's identity keeps customers, stores and other Partimers safe, and helps stop fraud.",
]),
("You can sign up first", [
 "You can create your account without verifying. Until you complete the check, your profile shows <b>Not verified</b> and you can't be accepted for paid tasks or withdraw money.",
]),
("What we ask for", [
 ("ul", ["<b>Date of birth:</b> you must be 18 or over.",
         "<b>NIN:</b> your 11-digit National Identification Number.",
         "<b>One ID photo:</b> NIN slip or card, voter's card, driver's licence or international passport. The name and photo must match you.",
         "<b>A selfie,</b> to compare with your ID.",
         "<b>Your CV.</b> Everyone uploads one, even a short one.",
         "<b>Proof of enrolment</b> if you chose Student tasks: an admission or acceptance letter, a current school ID, or a letter from your school."]),
 "Some tasks need more, such as a trade certificate. The task will say.",
]),
("How your NIN is checked", [
 "With your consent, we check your NIN and details with the National Identity Management Commission (NIMC) through a licensed verification partner. Our team also looks at what you send. Only staff who review identity checks can see your documents, and every view is logged.",
]),
("What each status means", [
 ("ul", ["<b>Not verified:</b> you haven't finished the check yet.",
         "<b>Under review:</b> we have everything and are checking it.",
         "<b>Verified:</b> you're cleared to take paid tasks and withdraw.",
         "<b>Needs another look:</b> something didn't match or wasn't clear. The app tells you what to fix."]),
]),
("How long we keep it", [
 "We keep your identity check while your account is open and afterwards only as long as the law requires. See our <a href=\"/legal/privacy\">Privacy Policy</a> for your rights.",
]),
]))
