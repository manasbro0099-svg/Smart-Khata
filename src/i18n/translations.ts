import type {
  FamilyRole,
  GroceryUnit,
  Language,
  OrderStatus,
  PaymentMode,
  TransactionType,
} from '@/src/types/khata';

export const CATEGORY_PRESETS: Record<string, { en: string; hi: string }> = {
  Groceries: { en: 'Groceries', hi: 'किराना व राशन' },
  Utilities: { en: 'Utilities & Bills', hi: 'बिजली-पानी बिल' },
  Rent: { en: 'Rent & Housing', hi: 'किराया व आवास' },
  Salary: { en: 'Salary & Wages', hi: 'वेतन व मजदूरी' },
  Business: { en: 'Business Income', hi: 'व्यापार आय' },
  Healthcare: { en: 'Healthcare', hi: 'स्वास्थ्य व दवाई' },
  Education: { en: 'Education', hi: 'शिक्षा व फीस' },
  Travel: { en: 'Travel & Fuel', hi: 'यात्रा व ईंधन' },
  Household: { en: 'Household & Supplies', hi: 'घरेलू सामान' },
  Udhar: { en: 'Udhar / Credit', hi: 'उधार / लेन-देन' },
  Other: { en: 'Other', hi: 'अन्य' },
};

export const UNIT_LABELS: Record<GroceryUnit, { en: string; hi: string }> = {
  kg: { en: 'kg', hi: 'किग्रा' },
  gram: { en: 'gram', hi: 'ग्राम' },
  litre: { en: 'litre', hi: 'लीटर' },
  ml: { en: 'ml', hi: 'मिली' },
  packet: { en: 'packet', hi: 'पैकेट' },
  piece: { en: 'piece', hi: 'पीस' },
  dozen: { en: 'dozen', hi: 'दर्जन' },
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, { en: string; hi: string }> = {
  draft: { en: 'Draft', hi: 'ड्राफ्ट' },
  shared: { en: 'Shared', hi: 'साझा किया गया' },
  accepted: { en: 'Accepted', hi: 'स्वीकृत' },
  quotation_ready: { en: 'Quotation Ready', hi: 'कोटेशन तैयार' },
  awaiting_customer_approval: { en: 'Awaiting Approval', hi: 'स्वीकृति प्रतीक्षित' },
  approved: { en: 'Approved', hi: 'अनुमोदित' },
  rejected: { en: 'Rejected', hi: 'अस्वीकृत' },
  preparing: { en: 'Preparing', hi: 'तैयारी जारी' },
  ready: { en: 'Ready', hi: 'तैयार है' },
  out_for_delivery: { en: 'Out for Delivery', hi: 'डिलीवरी पर' },
  delivered: { en: 'Delivered', hi: 'डिलीवर हुआ' },
  cancelled: { en: 'Cancelled', hi: 'रद्द' },
};

export const translations = {
  en: {
    brand: 'Smart Khata',
    tagline: "Your Family's Digital Finance & Grocery Companion.",
    languageName: 'English',
    switchLang: 'हिन्दी',
    // Landing
    navFeatures: 'Features',
    navHowItWorks: 'How it Works',
    navBenefits: 'Benefits',
    navRoles: 'Workspaces',
    loginBtn: 'Log In',
    signupBtn: 'Get Started',
    // Auth
    loginTitle: 'Sign in to Smart Khata',
    loginSubtitle: 'Access your family finance ledger, shopkeeper portal, or admin console.',
    signupTitle: 'Create your Smart Khata account',
    signupSubtitle: 'Choose your workspace role and get started in seconds.',
    forgotTitle: 'Reset your password',
    forgotSubtitle: 'Enter your registered email and we will send a secure reset link.',
    fullName: 'Full Name',
    fullNamePlaceholder: 'e.g., Rajesh Sharma',
    emailAddress: 'Email Address',
    emailPlaceholder: 'name@example.com',
    password: 'Password',
    passwordPlaceholder: 'At least 6 characters',
    confirmPassword: 'Confirm Password',
    confirmPasswordPlaceholder: 'Re-enter your password',
    rememberMe: 'Remember login session on this device',
    forgotPasswordLink: 'Forgot password?',
    signInBtn: 'Sign In',
    signingIn: 'Signing in...',
    createAccountBtn: 'Create Account',
    creatingAccount: 'Creating account...',
    continueWithGoogle: 'Continue with Google',
    orDivider: 'or',
    noAccountPrompt: 'New to Smart Khata?',
    goToSignup: 'Create an account',
    hasAccountPrompt: 'Already have an account?',
    goToLogin: 'Sign in',
    sendResetBtn: 'Send Reset Link',
    sendingReset: 'Sending link...',
    backToLogin: 'Back to Sign In',
    resetEmailSent: 'Password reset link sent! Check your inbox and spam folder.',
    passwordMismatch: 'Passwords do not match.',
    passwordTooShort: 'Password must be at least 6 characters long.',
    invalidName: 'Please enter your full name.',
    invalidEmail: 'Please enter a valid email address.',
    // Email Verification
    verifyTitle: 'Verify your email address',
    verifySubtitle: 'We sent a verification link to your email. Please verify before accessing Smart Khata.',
    verifyEmailLabel: 'Verification sent to',
    checkVerifiedBtn: 'I have verified my email — Continue',
    checkingVerification: 'Checking status...',
    resendVerifyBtn: 'Resend verification email',
    resendCooldown: 'Resend available in',
    verificationResent: 'Verification email resent! Please check your inbox.',
    notVerifiedYet: 'Your email is not verified yet. Please click the link in your email and try again.',
    logoutBtn: 'Log Out',
    // Roles
    roleOwner: 'Family Owner',
    roleMember: 'Family Member',
    roleReadonly: 'Read-only Member',
    roleShopkeeper: 'Shopkeeper',
    roleAdmin: 'Admin',
    // Common UI
    loadingKhata: 'Loading Smart Khata...',
    errorGeneric: 'Something went wrong. Please try again.',
    saveBtn: 'Save',
    savingBtn: 'Saving...',
    cancelBtn: 'Cancel',
    deleteAction: 'Delete',
    editAction: 'Edit',
    copyBtn: 'Copy',
    copiedBtn: 'Copied',
    readOnlyBadge: 'Read-only access',
    addEntryBtn: 'Add Entry',
    // Family Tabs
    navOverview: 'Overview',
    navTransactions: 'Transactions',
    navGrocery: 'Grocery Lists',
    navOrders: 'Orders & QR',
    navInvoices: 'Invoices',
    navUdhar: 'Udhar Book',
    navBudgets: 'Budgets',
    navFamily: 'Family',
    navNotifications: 'Notifications',
    navSettings: 'Settings',
    // Shopkeeper Tabs
    shopOverview: 'Overview',
    shopReceive: 'Receive Order',
    shopOrders: 'Orders',
    shopInvoices: 'Invoices',
    shopProfile: 'Shop Profile',
    // Admin Tabs
    adminOverview: 'Overview',
    adminUsers: 'Users',
    adminShops: 'Shops',
    adminFamilies: 'Families',
    adminOrders: 'Orders',
    adminAudit: 'Audit Logs',
    // Finance KPIs
    netBalance: 'Remaining Balance',
    totalIncome: 'Monthly Income',
    totalExpense: 'Monthly Expenses',
    cashTxLabel: 'Cash Transactions',
    upiTxLabel: 'UPI & Online',
    netUdhar: 'Net Udhar',
    udharToReceive: 'To Receive',
    udharToPay: 'To Pay',
    monthlyBudgetUsage: 'Monthly Budget Progress',
    cashflowHeading: '6-Month Income vs Expense',
    recentEntriesHeading: 'Recent Transactions',
    viewAllLedger: 'View all',
    noTransactionsYet: 'No transactions recorded yet',
    noTransactionsDesc: 'Start tracking household income, daily expenses, and Udhar balances.',
    logFirstEntry: 'Add First Transaction',
    entriesCount: 'entries',
    // Ledger
    searchPlaceholder: 'Search by note, party, category, or member...',
    filterAll: 'All',
    filterIncome: 'Income',
    filterExpense: 'Expense',
    filterUdharGiven: 'Udhar Given',
    filterUdharReceived: 'Udhar Received',
    exportCsvBtn: 'Export CSV',
    colDate: 'Date',
    colCategoryParty: 'Category & Party',
    colType: 'Type',
    colMode: 'Mode',
    colAddedBy: 'Added By',
    colAmount: 'Amount',
    colActions: 'Actions',
    settledLabel: 'Settled',
    pendingLabel: 'Pending',
    markSettled: 'Mark settled',
    markPending: 'Reopen',
    // Transaction Modal
    addEntryTitle: 'Add Transaction',
    editEntryTitle: 'Edit Transaction',
    txTypeLabel: 'Type',
    txAmountLabel: 'Amount (INR)',
    txCategoryLabel: 'Category',
    txPartyLabel: 'Party / Person / Shop',
    txPartyPlaceholder: 'e.g., Ramesh Kirana Store',
    txPaymentModeLabel: 'Payment Method',
    txDateLabel: 'Date',
    txNoteLabel: 'Notes',
    txNotePlaceholder: 'Optional details for family members...',
    saveEntryBtn: 'Save Transaction',
    savingEntry: 'Saving...',
    modeCash: 'Cash',
    modeUpi: 'UPI',
    modeBank: 'Bank Transfer',
    modeCard: 'Card',
    modeRazorpay: 'Razorpay Online',
    // Udhar & Budgets
    udharHeading: 'Udhar / Party Khata',
    udharSubtitle: 'Track credit given to others and amounts payable by party.',
    noUdharParties: 'No Udhar accounts yet',
    noUdharPartiesDesc: 'Add an "Udhar Given" or "Udhar Received" entry to track party balances.',
    settleAllBtn: 'Settle All',
    budgetsHeading: 'Monthly Category Budgets',
    budgetsSubtitle: 'Monitor spending limits across household categories.',
    addBudgetBtn: 'Set Category Budget',
    budgetLimitLabel: 'Monthly Limit',
    spentThisMonth: 'Spent this month',
    remainingBudget: 'Remaining',
    overBudget: 'Over budget by',
    noBudgetsYet: 'No category budgets set',
    noBudgetsDesc: 'Set spending targets for groceries, utilities, or travel.',
    // Family
    familyHeading: 'Family Account & Permissions',
    familySubtitle: 'Invite members, assign permissions, and review household settings.',
    familyIdLabel: 'Family ID',
    inviteCodeCardTitle: 'Family Invitation Code',
    inviteCodeCardDesc: 'Share this code with trusted family members to join.',
    defaultJoinRoleLabel: 'Role for new code joins',
    rotateCodeBtn: 'Generate New Code',
    inviteByEmailTitle: 'Invite Member by Email',
    inviteByEmailDesc: 'The invited user sees this invitation automatically upon verified sign-in.',
    sendInviteBtn: 'Send Invitation',
    sendingInvite: 'Sending...',
    inviteSentSuccess: 'Invitation sent to',
    membersListTitle: 'Family Members',
    pendingSentInvitesTitle: 'Email Invitations',
    revokeBtn: 'Revoke',
    removeMemberBtn: 'Remove',
    leaveFamilyBtn: 'Leave Family',
    youTag: 'You',
    familySettingsTitle: 'Family Settings',
    familyNameLabel: 'Family / Household Name',
    familyNamePlaceholder: 'e.g., Sharma Family',
    currencyLabel: 'Currency',
    monthlyBudgetLabel: 'Monthly Budget Target',
    saveSettingsBtn: 'Save Family Settings',
    settingsSaved: 'Family settings updated.',
    // Settings
    settingsHeading: 'Account & Security Settings',
    settingsSubtitle: 'Manage profile, language preference, and authentication security.',
    profileSectionTitle: 'Personal Profile',
    securitySectionTitle: 'Security & Session',
    verifiedBadge: 'Email Verified',
    sendResetFromSettings: 'Send Password Reset Email',
    languagePrefLabel: 'Language (भाषा)',
    saveProfileBtn: 'Save Profile',
    profileSaved: 'Profile updated successfully.',
    emailProviderDisabledTitle: 'Enable Email/Password Sign-In in Firebase Console',
    emailProviderDisabledDesc: 'Google Sign-In is active. To enable Email/Password login and signup, turn on the Email/Password provider in Firebase Authentication > Sign-in method for project:',
    // Onboarding
    onboardingTitle: 'Set up your Smart Khata workspace',
    onboardingSubtitle: 'Create a household, join a family with an invite code, or register your grocery shop.',
    createFamilyTab: 'Create Family',
    joinFamilyTab: 'Join Family',
    createShopTab: 'Register Shop',
    inviteCodeLabel: 'Family Invitation Code',
    inviteCodePlaceholder: 'e.g., SK8M4P2N9Q',
    createFamilyBtn: 'Create Family Khata',
    creatingFamily: 'Creating...',
    joinFamilyBtn: 'Join Family',
    joiningFamily: 'Joining...',
    pendingInvitesTitle: 'Pending Email Invitations',
    pendingInviteFrom: 'Invited as',
    acceptJoinBtn: 'Accept & Join',
    invalidInviteCode: 'Invitation code is invalid or no longer active.',
  },
  hi: {
    brand: 'स्मार्ट खाता',
    tagline: 'आपके परिवार का डिजिटल वित्त और किराना साथी।',
    languageName: 'हिन्दी',
    switchLang: 'English',
    // Landing
    navFeatures: 'विशेषताएँ',
    navHowItWorks: 'कैसे काम करता है',
    navBenefits: 'लाभ',
    navRoles: 'पोर्टल',
    loginBtn: 'लॉग इन',
    signupBtn: 'शुरू करें',
    // Auth
    loginTitle: 'स्मार्ट खाता में साइन इन करें',
    loginSubtitle: 'अपने परिवार का खाता, दुकानदार पैनल या एडमिन कंसोल खोलें।',
    signupTitle: 'नया स्मार्ट खाता बनाएँ',
    signupSubtitle: 'अपनी भूमिका चुनें और तुरंत शुरुआत करें।',
    forgotTitle: 'पासवर्ड रीसेट करें',
    forgotSubtitle: 'अपना पंजीकृत ईमेल दर्ज करें, हम रीसेट लिंक भेजेंगे।',
    fullName: 'पूरा नाम',
    fullNamePlaceholder: 'जैसे: राजेश शर्मा',
    emailAddress: 'ईमेल पता',
    emailPlaceholder: 'name@example.com',
    password: 'पासवर्ड',
    passwordPlaceholder: 'कम से कम 6 अक्षर',
    confirmPassword: 'पासवर्ड की पुष्टि करें',
    confirmPasswordPlaceholder: 'पासवर्ड दोबारा दर्ज करें',
    rememberMe: 'इस डिवाइस पर लॉगिन याद रखें',
    forgotPasswordLink: 'पासवर्ड भूल गए?',
    signInBtn: 'साइन इन करें',
    signingIn: 'साइन इन हो रहा है...',
    createAccountBtn: 'खाता बनाएँ',
    creatingAccount: 'खाता बन रहा है...',
    continueWithGoogle: 'Google से जारी रखें',
    orDivider: 'या',
    noAccountPrompt: 'स्मार्ट खाता पर नए हैं?',
    goToSignup: 'नया खाता बनाएँ',
    hasAccountPrompt: 'पहले से खाता है?',
    goToLogin: 'साइन इन करें',
    sendResetBtn: 'रीसेट लिंक भेजें',
    sendingReset: 'लिंक भेजा जा रहा है...',
    backToLogin: 'साइन इन पर वापस जाएँ',
    resetEmailSent: 'पासवर्ड रीसेट लिंक भेज दिया गया है! अपना इनबॉक्स जाँचें।',
    passwordMismatch: 'दोनों पासवर्ड मेल नहीं खाते।',
    passwordTooShort: 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।',
    invalidName: 'कृपया अपना पूरा नाम दर्ज करें।',
    invalidEmail: 'कृपया सही ईमेल पता दर्ज करें।',
    // Verify
    verifyTitle: 'अपना ईमेल सत्यापित करें',
    verifySubtitle: 'हमने आपके ईमेल पर सत्यापन लिंक भेजा है। आगे बढ़ने से पहले ईमेल सत्यापित करें।',
    verifyEmailLabel: 'सत्यापन लिंक भेजा गया',
    checkVerifiedBtn: 'मैंने ईमेल सत्यापित कर लिया — आगे बढ़ें',
    checkingVerification: 'जाँच हो रही है...',
    resendVerifyBtn: 'सत्यापन ईमेल दोबारा भेजें',
    resendCooldown: 'दोबारा भेजें',
    verificationResent: 'सत्यापन ईमेल दोबारा भेजा गया।',
    notVerifiedYet: 'आपका ईमेल अभी सत्यापित नहीं हुआ है। कृपया लिंक पर क्लिक करें।',
    logoutBtn: 'लॉग आउट',
    // Roles
    roleOwner: 'परिवार स्वामी',
    roleMember: 'परिवार सदस्य',
    roleReadonly: 'केवल देखने वाले सदस्य',
    roleShopkeeper: 'दुकानदार',
    roleAdmin: 'एडमिन',
    // Common
    loadingKhata: 'स्मार्ट खाता लोड हो रहा है...',
    errorGeneric: 'कुछ गलत हुआ। कृपया पुनः प्रयास करें।',
    saveBtn: 'सहेजें',
    savingBtn: 'सहेजा जा रहा है...',
    cancelBtn: 'रद्द करें',
    deleteAction: 'हटाएँ',
    editAction: 'बदलें',
    copyBtn: 'कॉपी करें',
    copiedBtn: 'कॉपी हो गया',
    readOnlyBadge: 'केवल देखने की अनुमति',
    addEntryBtn: 'नई प्रविष्टि',
    // Tabs
    navOverview: 'सारांश',
    navTransactions: 'लेन-देन',
    navGrocery: 'किराना सूची',
    navOrders: 'ऑर्डर व QR',
    navInvoices: 'इनवॉइस',
    navUdhar: 'उधार खाता',
    navBudgets: 'बजट',
    navFamily: 'परिवार',
    navNotifications: 'सूचनाएँ',
    navSettings: 'सेटिंग्स',
    shopOverview: 'सारांश',
    shopReceive: 'ऑर्डर प्राप्त करें',
    shopOrders: 'ऑर्डर',
    shopInvoices: 'इनवॉइस',
    shopProfile: 'दुकान प्रोफ़ाइल',
    adminOverview: 'सारांश',
    adminUsers: 'उपयोगकर्ता',
    adminShops: 'दुकानें',
    adminFamilies: 'परिवार',
    adminOrders: 'ऑर्डर',
    adminAudit: 'ऑडिट लॉग',
    // Finance KPIs
    netBalance: 'शेष राशि',
    totalIncome: 'मासिक आय',
    totalExpense: 'मासिक खर्च',
    cashTxLabel: 'नकद लेन-देन',
    upiTxLabel: 'UPI व ऑनलाइन',
    netUdhar: 'कुल उधार',
    udharToReceive: 'लेना बाकी',
    udharToPay: 'देना बाकी',
    monthlyBudgetUsage: 'मासिक बजट प्रगति',
    cashflowHeading: '6 महीने की आय बनाम खर्च',
    recentEntriesHeading: 'हाल के लेन-देन',
    viewAllLedger: 'सभी देखें',
    noTransactionsYet: 'अभी तक कोई लेन-देन दर्ज नहीं है',
    noTransactionsDesc: 'आय, खर्च और उधार रिकॉर्ड करना शुरू करें।',
    logFirstEntry: 'पहला लेन-देन जोड़ें',
    entriesCount: 'प्रविष्टियाँ',
    // Ledger
    searchPlaceholder: 'विवरण, व्यक्ति, श्रेणी या सदस्य से खोजें...',
    filterAll: 'सभी',
    filterIncome: 'आय (जमा)',
    filterExpense: 'खर्च (नामे)',
    filterUdharGiven: 'उधार दिया',
    filterUdharReceived: 'उधार लिया',
    exportCsvBtn: 'CSV डाउनलोड',
    colDate: 'दिनांक',
    colCategoryParty: 'श्रेणी व व्यक्ति',
    colType: 'प्रकार',
    colMode: 'माध्यम',
    colAddedBy: 'सदस्य',
    colAmount: 'राशि',
    colActions: 'कार्रवाई',
    settledLabel: 'चुकता',
    pendingLabel: 'बाकी',
    markSettled: 'चुकता करें',
    markPending: 'पुनः खोलें',
    // Transaction Modal
    addEntryTitle: 'नया लेन-देन जोड़ें',
    editEntryTitle: 'लेन-देन संपादित करें',
    txTypeLabel: 'प्रकार',
    txAmountLabel: 'राशि (INR)',
    txCategoryLabel: 'श्रेणी',
    txPartyLabel: 'व्यक्ति / दुकान',
    txPartyPlaceholder: 'जैसे: रमेश किराना स्टोर',
    txPaymentModeLabel: 'भुगतान माध्यम',
    txDateLabel: 'दिनांक',
    txNoteLabel: 'विवरण / टिप्पणी',
    txNotePlaceholder: 'परिवार के सदस्यों के लिए नोट...',
    saveEntryBtn: 'सहेजें',
    savingEntry: 'सहेजा जा रहा है...',
    modeCash: 'नकद',
    modeUpi: 'UPI',
    modeBank: 'बैंक ट्रांसफर',
    modeCard: 'कार्ड',
    modeRazorpay: 'Razorpay ऑनलाइन',
    // Udhar & Budgets
    udharHeading: 'उधार / पार्टी खाता',
    udharSubtitle: 'व्यक्ति के अनुसार लेना और देना बाकी देखें।',
    noUdharParties: 'अभी कोई उधार खाता नहीं है',
    noUdharPartiesDesc: '"उधार दिया" या "उधार लिया" प्रविष्टि जोड़ें।',
    settleAllBtn: 'सभी चुकता करें',
    budgetsHeading: 'मासिक श्रेणी बजट',
    budgetsSubtitle: 'श्रेणियों के अनुसार मासिक खर्च की सीमा देखें।',
    addBudgetBtn: 'बजट सेट करें',
    budgetLimitLabel: 'मासिक सीमा',
    spentThisMonth: 'इस माह खर्च',
    remainingBudget: 'शेष बजट',
    overBudget: 'बजट से अधिक',
    noBudgetsYet: 'कोई बजट सेट नहीं है',
    noBudgetsDesc: 'किराना, बिजली-पानी या यात्रा के लिए बजट तय करें।',
    // Family
    familyHeading: 'परिवार खाता और अनुमतियाँ',
    familySubtitle: 'सदस्यों को आमंत्रित करें और अनुमतियाँ प्रबंधित करें।',
    familyIdLabel: 'परिवार आईडी',
    inviteCodeCardTitle: 'परिवार आमंत्रण कोड',
    inviteCodeCardDesc: 'इस कोड को परिवार के सदस्यों के साथ साझा करें।',
    defaultJoinRoleLabel: 'कोड से जुड़ने की भूमिका',
    rotateCodeBtn: 'नया कोड बनाएँ',
    inviteByEmailTitle: 'ईमेल से आमंत्रित करें',
    inviteByEmailDesc: 'आमंत्रित सदस्य लॉगिन करते ही निमंत्रण देख पाएँगे।',
    sendInviteBtn: 'आमंत्रण भेजें',
    sendingInvite: 'भेजा जा रहा है...',
    inviteSentSuccess: 'आमंत्रण भेजा गया:',
    membersListTitle: 'परिवार के सदस्य',
    pendingSentInvitesTitle: 'ईमेल आमंत्रण',
    revokeBtn: 'रद्द करें',
    removeMemberBtn: 'हटाएँ',
    leaveFamilyBtn: 'परिवार छोड़ें',
    youTag: 'आप',
    familySettingsTitle: 'परिवार सेटिंग्स',
    familyNameLabel: 'परिवार का नाम',
    familyNamePlaceholder: 'जैसे: शर्मा परिवार',
    currencyLabel: 'मुद्रा',
    monthlyBudgetLabel: 'मासिक बजट लक्ष्य',
    saveSettingsBtn: 'सेटिंग्स सहेजें',
    settingsSaved: 'सेटिंग्स अपडेट हो गईं।',
    // Settings
    settingsHeading: 'खाता और सुरक्षा सेटिंग्स',
    settingsSubtitle: 'प्रोफ़ाइल, भाषा और सुरक्षा प्रबंधित करें।',
    profileSectionTitle: 'व्यक्तिगत प्रोफ़ाइल',
    securitySectionTitle: 'सुरक्षा और सत्र',
    verifiedBadge: 'ईमेल सत्यापित',
    sendResetFromSettings: 'पासवर्ड रीसेट ईमेल भेजें',
    languagePrefLabel: 'भाषा (Language)',
    saveProfileBtn: 'प्रोफ़ाइल सहेजें',
    profileSaved: 'प्रोफ़ाइल सहेजी गई।',
    emailProviderDisabledTitle: 'Firebase Console में Email/Password सक्षम करें',
    emailProviderDisabledDesc: 'Google साइन-इन सक्रिय है। ईमेल/पासवर्ड के लिए Firebase Authentication > Sign-in method में Email/Password सक्षम करें (Project:',
    // Onboarding
    onboardingTitle: 'अपना स्मार्ट खाता कार्यक्षेत्र सेट करें',
    onboardingSubtitle: 'नया परिवार बनाएँ, आमंत्रण कोड से जुड़ें या अपनी किराना दुकान पंजीकृत करें।',
    createFamilyTab: 'परिवार बनाएँ',
    joinFamilyTab: 'परिवार से जुड़ें',
    createShopTab: 'दुकान पंजीकृत करें',
    inviteCodeLabel: 'परिवार आमंत्रण कोड',
    inviteCodePlaceholder: 'जैसे: SK8M4P2N9Q',
    createFamilyBtn: 'परिवार खाता बनाएँ',
    creatingFamily: 'बन रहा है...',
    joinFamilyBtn: 'परिवार में शामिल हों',
    joiningFamily: 'जुड़ रहे हैं...',
    pendingInvitesTitle: 'लंबित ईमेल आमंत्रण',
    pendingInviteFrom: 'आमंत्रित भूमिका',
    acceptJoinBtn: 'स्वीकार करें और जुड़ें',
    invalidInviteCode: 'आमंत्रण कोड अमान्य या निष्क्रिय है।',
  },
} as const;

export function getRoleLabel(role: FamilyRole, lang: Language): string {
  const t = translations[lang];
  if (role === 'owner') return t.roleOwner;
  if (role === 'member') return t.roleMember;
  return t.roleReadonly;
}

export function getTxTypeLabel(type: TransactionType, lang: Language): string {
  const t = translations[lang];
  if (type === 'income') return t.filterIncome;
  if (type === 'expense') return t.filterExpense;
  if (type === 'udhar_given') return t.filterUdharGiven;
  return t.filterUdharReceived;
}

export function getPaymentModeLabel(mode: PaymentMode, lang: Language): string {
  const t = translations[lang];
  if (mode === 'cash') return t.modeCash;
  if (mode === 'upi') return t.modeUpi;
  if (mode === 'bank') return t.modeBank;
  if (mode === 'razorpay') return t.modeRazorpay;
  return t.modeCard;
}

export function getCategoryLabel(category: string, lang: Language): string {
  return CATEGORY_PRESETS[category]?.[lang] || category;
}

export function getUnitLabel(unit: GroceryUnit, lang: Language): string {
  return UNIT_LABELS[unit]?.[lang] || unit;
}

export function getOrderStatusLabel(status: OrderStatus, lang: Language): string {
  return ORDER_STATUS_LABELS[status]?.[lang] || status;
}

export function mapAuthError(error: unknown, lang: Language): { message: string; isProviderDisabled?: boolean } {
  const code = (error as { code?: string })?.code || '';
  const msg = error instanceof Error ? error.message : '';

  if (code === 'auth/operation-not-allowed' || msg.includes('operation-not-allowed')) {
    return {
      isProviderDisabled: true,
      message:
        lang === 'hi'
          ? 'Firebase प्रोजेक्ट में Email/Password प्रदाता अभी सक्षम नहीं है। कृपया Google से साइन इन करें या Firebase Console में इसे सक्षम करें।'
          : 'Email/Password sign-in is not yet enabled in Firebase Console. Use Google Sign-In immediately, or enable Email/Password in Firebase Authentication.',
    };
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return {
      message:
        lang === 'hi'
          ? 'ईमेल या पासवर्ड गलत है। कृपया जाँच कर पुनः प्रयास करें।'
          : 'Invalid email or password. Please check your credentials and try again.',
    };
  }
  if (code === 'auth/email-already-in-use') {
    return {
      message:
        lang === 'hi'
          ? 'यह ईमेल पहले से पंजीकृत है। कृपया साइन इन करें।'
          : 'An account with this email already exists. Please sign in or reset your password.',
    };
  }
  if (code === 'auth/weak-password') {
    return {
      message:
        lang === 'hi'
          ? 'पासवर्ड बहुत कमजोर है। कृपया कम से कम 6 अक्षर चुनें।'
          : 'Password is too weak. Please choose at least 6 characters.',
    };
  }
  if (code === 'auth/invalid-email') return { message: translations[lang].invalidEmail };
  if (code === 'auth/too-many-requests') {
    return {
      message:
        lang === 'hi'
          ? 'बहुत अधिक प्रयास किए गए। कृपया कुछ मिनट बाद प्रयास करें।'
          : 'Too many attempts. Please wait a few minutes and try again.',
    };
  }
  if (code === 'auth/popup-closed-by-user') {
    return {
      message:
        lang === 'hi'
          ? 'Google साइन-इन विंडो बंद हो गई। कृपया पुनः प्रयास करें।'
          : 'Google Sign-In popup was closed before completing.',
    };
  }
  if (code === 'auth/network-request-failed') {
    return {
      message:
        lang === 'hi'
          ? 'नेटवर्क त्रुटि। कृपया इंटरनेट कनेक्शन जाँचें।'
          : 'Network error. Please check your internet connection.',
    };
  }
  return { message: msg || translations[lang].errorGeneric };
}
