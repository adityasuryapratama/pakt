const STORAGE_KEY = 'pakt_live_v2';

const AVATAR_STYLES = [
  { id: 'adventurer', label: 'Illustrated' },
  { id: 'lorelei', label: 'Editorial' },
  { id: 'micah', label: 'Playful' },
  { id: 'notionists', label: 'Minimal' },
];

const CURATED_SONGS = [
  { id: 's1', title: 'Backburner', artist: 'NIKI', url: 'https://open.spotify.com/search/NIKI%20Backburner' },
  { id: 's2', title: 'Pink + White', artist: 'Frank Ocean', url: 'https://open.spotify.com/search/Frank%20Ocean%20Pink%20White' },
  { id: 's3', title: 'Sofia', artist: 'Clairo', url: 'https://open.spotify.com/search/Clairo%20Sofia' },
  { id: 's4', title: 'beside you', artist: 'keshi', url: 'https://open.spotify.com/search/keshi%20beside%20you' },
  { id: 's5', title: 'lofi study beats', artist: 'Spotify Focus', url: 'https://open.spotify.com/search/lofi%20study%20beats' },
];

function avatarImgUrl(member) {
  if (member.avatar?.useRealPhoto && member.avatar?.rawPhoto) return member.avatar.rawPhoto;
  const style = member.avatar?.style || 'adventurer';
  const seed = encodeURIComponent(member.avatar?.seed || member.name || 'pakt');
  const bg = (member.avatar?.bg || '#EFECE4').replace('#', '');
  let url = `https://api.dicebear.com/9.x/${style}/svg?seed=${seed}&backgroundColor=${bg}&radius=18`;
  if (style === 'adventurer') {
    if (member.avatar?.glasses) url += '&glassesProbability=100';
    else url += '&glassesProbability=0';
    if (member.avatar?.skinHex) url += `&skinColor=${member.avatar.skinHex}`;
    if (member.avatar?.hairHex) url += `&hairColor=${member.avatar.hairHex}`;
  } else if (style === 'lorelei') {
    if (member.avatar?.glasses) url += '&glassesProbability=100';
  }
  return url;
}

/* Smart Selfie → Matching Template Analyzer (no muddy posterize filter!) */
function analyzeSelfieForTemplate(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 64; c.height = 64;
      const ctx = c.getContext('2d');
      const minSide = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - minSide) / 2, (img.height - minSide) / 2, minSide, minSide, 0, 0, 64, 64);
      const px = (x, y) => ctx.getImageData(x, y, 1, 1).data;
      const toHex = (d) => [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
      const skin = px(32, 34);
      const hair = px(32, 10);
      const bg = px(4, 4);
      // Center-crop clean natural photo for optional "Real photo" toggle
      const sq = document.createElement('canvas');
      sq.width = 320; sq.height = 320;
      sq.getContext('2d').drawImage(img, (img.width - minSide) / 2, (img.height - minSide) / 2, minSide, minSide, 0, 0, 320, 320);
      resolve({
        skinHex: toHex(skin),
        hairHex: toHex(hair),
        bgHex: '#' + toHex([Math.min(248, bg[0] + 55), Math.min(245, bg[1] + 55), Math.min(240, bg[2] + 55)]),
        rawPhoto: sq.toDataURL('image/jpeg', 0.88),
      });
    };
    img.src = dataUrl;
  });
}

/* Gentle Web Audio Lo-fi Chord Preview for Post Audio Toggle */
let audioCtx = null;
let playingPostId = null;
let audioTimer = null;

function stopSongPreview() {
  clearInterval(audioTimer);
  audioTimer = null;
  playingPostId = null;
  document.querySelectorAll('.sound-fab').forEach((b) => {
    b.classList.remove('playing');
    b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
  });
}

function playSongPreview(postId) {
  if (playingPostId === postId) {
    stopSongPreview();
  if (typeof window.stopSongPreviewReal === 'function') window.stopSongPreviewReal();
    return;
  }
  stopSongPreview();
  if (typeof window.stopSongPreviewReal === 'function') window.stopSongPreviewReal();
  playingPostId = postId;
  const btn = document.querySelector(`[data-toggle-audio="${postId}"]`);
  if (btn) {
    btn.classList.add('playing');
    btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>`;
  }
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const chords = [
      [261.63, 329.63, 392.0], // C
      [220.0, 261.63, 329.63], // Am
      [174.61, 220.0, 261.63], // F
      [196.0, 246.94, 293.66], // G
    ];
    let idx = 0;
    const triggerChord = () => {
      if (playingPostId !== postId) return;
      const now = audioCtx.currentTime;
      chords[idx % chords.length].forEach((freq) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.032, now + 0.18);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 1.55);
      });
      idx += 1;
    };
    triggerChord();
    audioTimer = setInterval(triggerChord, 1600);
  } catch {
    // Silent fallback if audio blocked
  }
}

const I18N = {
  en: {
    filterAll: 'All',
    filterFollowing: 'Following',
    filterGroup: 'Groups',
    followingWord: 'following',
    followersWord: 'followers',
    postsWord: 'updates',
    groupsTitle: 'Groups',
    newGroup: '+ New',
    spinBtn: 'Spin',
    tasksLabel: 'To-do',
    addTaskPh: 'Add something to the list...',
    addBtn: 'Add',
    tasksTitle: 'Today',
    dayStreak: 'day streak',
    personalLabel: 'My list',
    addPersonalPh: 'What are you working on?',
    dailyReminder: 'Daily nudge',
    enableBtn: 'Turn on',
    characterLabel: 'Your character',
    liveLabel: 'Shows up everywhere',
    yourNamePh: 'Enter your name',
    nameLabel: 'Name',
    skinLabel: 'Skin',
    hairStyleLabel: 'Hair',
    hairColorLabel: 'Hair color',
    outfitLabel: 'Hoodie',
    moodLabel: 'Mood',
    accLabel: 'Extras',
    languageLabel: 'Language',
    themeLabel: 'Theme',
    accountSettings: 'Account & security',
    signOutBtn: 'Sign out',
    signedInAs: 'Signed in as',
    currentPass: 'Current password',
    newPass: 'New password',
    savePass: 'Update password',
    passUpdated: 'Password updated',
    authTagline: 'Track group work, share quick proof, keep your streak.',
    continueGoogle: 'Continue with Google',
    continuePhone: 'Continue with phone',
    orLabel: 'or',
    emailOrPhonePh: 'Email or phone number',
    passwordPh: 'Password',
    continueEmail: 'Continue',
    skipAuth: 'Just look around',
    obFocusTitle: 'What are you mostly using this for?',
    obFocusSub: "We'll tailor your home view to match.",
    focusGroups: 'Group projects',
    focusGroupsSub: "Split tasks fairly & see who's moving",
    focusStudy: 'Daily study',
    focusStudySub: 'Stay consistent with quick proof logs',
    focusExams: 'Exam prep',
    focusExamsSub: 'Deadlines synced straight to calendar',
    focusSide: 'Side projects',
    focusSideSub: "Share what you're building with friends",
    nextBtn: 'Next',
    obCharTitle: 'Make your character',
    obCharSub: 'Your friends see this on the feed and in your groups.',
    startBtn: "Let's go",
    editCharBtn: 'Edit character',
    settingsBtn: 'Settings',
    myUpdatesTab: 'Updates',
    repostsTab: 'Reposts',
    bioLabel: 'Bio',
    doneBtn: 'Done',
    tagFriendsLabel: 'Tag friends',
    commentsTitle: 'Comments',
    commentPh: 'Drop a comment...',
    sendBtn: 'Send',
    repostedLabel: 'You reposted',
    noComments: 'No comments yet.',
    emptyProfilePosts: 'No updates posted yet.',
    emptyReposts: 'Nothing reposted yet.',
    continueBtn: 'Continue',
    pikoDoneTitle: 'Pact kept!',
    pikoDoneSub: 'Your group just moved closer to done.',
    pikoAllDoneTitle: 'Project wrapped!',
    pikoAllDoneSub: 'Every single task is done. Take a breather.',
    pikoPostTitle: 'Update dropped!',
    pikoPostSub: 'Proof is live and your streak is safe.',
    splashTag: 'Promises you actually keep.',
    replayIntro: 'Replay intro',
    privateTab: 'Private',
    musicLabel: 'Soundtrack (Spotify)',
    privacyLabel: 'Visibility',
    defaultPrivacy: 'Default privacy',
    visPublic: 'Public',
    visFollowers: 'Followers',
    visPrivate: 'Private',
    styleLabel: 'Art style',
    bgLabel: 'Backdrop',
    openStudioBtn: 'Camera & more',
    shuffleBtn: 'Shuffle',
    tapToEnter: 'Tap anywhere',
    glassesOpt: 'Glasses',
    hatOpt: 'New look',
    useRealPhoto: 'Real photo',
    matchedSelfieMsg: 'Matched your skin & hair tones to template. Toggle glasses below!',
    takeSelfieBtn: 'Take selfie',
    fromGalleryBtn: 'Gallery',
    cancelBtn: 'Cancel',
    selfieCreated: 'Portrait updated',
    allMonths: 'All',
    spotifyConnected: 'Connected',
    spotifyConnect: 'Connect ›',
    emptyPrivate: 'No private updates yet.',
    drag3DHint: 'Drag to spin 360°',
    inviteFromFollowing: 'From people you follow',
    inviteBtn: 'Invite',
    inviteTitle: 'Invite your group',
    inviteSub: 'Share one link — teammates can see tasks right away before signing up.',
    copyBtn: 'Copy',
    copiedToast: 'Invite link copied',
    shareWaBtn: 'Send to WhatsApp',
    exportDeadlineBtn: 'Export deadline (.ics)',
    addMemberPh: 'Or add teammate name...',
    memberAdded: 'Teammate added',
    nudgeBtn: 'Nudge',
    nudgeSent: 'Gentle nudge sent',
    crossGroupLabel: 'Across your groups',
    openTasksSuffix: 'open task(s) waiting',
    taskRemoved: 'Task removed',
    planBtn: 'Auto-split',
    planTitle: 'Turn brief into tasks',
    planSub: "Paste your assignment brief or upload a PDF/TXT. We'll draft tasks with effort weights and assign them fairly in one tap.",
    uploadBriefBtn: 'Upload PDF / TXT',
    sampleBriefBtn: 'Use sample brief',
    briefPh: 'Paste instructions, chapters (Ch 1, Ch 2...), or bullet points here...',
    generatePlanBtn: 'Suggest tasks & weights',
    suggestedPlan: 'Suggested plan',
    applyAndSpinBtn: 'Add tasks & Fair Spin All',
    fairSpinSub: 'Assigns every task across teammates at once, balanced by effort weight (Light / Medium / Heavy).',
    spinAllNow: 'Spin all fairly',
    orSingleSpin: 'Or spin one task',
    fairSpinDoneTitle: 'Fairly split!',
    fairSpinDoneSub: 'Everyone got a balanced load. Let’s build.',
    searchUsersPh: 'Search name or @handle...',
    editPostTitle: 'Edit post',
    saveChangesBtn: 'Save changes',
    deletePostBtn: 'Delete post',
    postUpdated: 'Post updated',
    postDeleted: 'Post deleted',
    noUsersFound: 'No people found yet.',
    resetDemo: 'Clear local data',
    navFeed: 'Feed',
    navGroups: 'Groups',
    navTasks: 'Today',
    navYou: 'You',
    postSheetTitle: 'Drop an update',
    whichTask: 'For',
    camPrompt: 'Show what you just got done',
    openCam: 'Camera',
    snapBtn: 'Snap',
    uploadBtn: 'Photos',
    retakeBtn: 'Retake',
    noteLabel: 'Quick note',
    notePh: 'e.g. finally got the charts to make sense',
    linkLabel: 'Link (optional)',
    postSubmit: 'Post & keep streak',
    spinTitle: 'Let the wheel pick',
    spinGo: 'Spin',
    newGroupTitle: 'Start a group',
    groupNameLabel: 'Project name',
    courseLabel: 'Class / tag',
    dueLabel: 'Due date',
    membersLabel: 'Friends (comma separated)',
    createGroupBtn: 'Create',
    notifTitle: 'Activity',
    follow: 'Follow',
    followingBtn: 'Following',
    cheer: 'Nice',
    unassigned: 'Open',
    duePrefix: 'Due',
    gcal: 'Add to Cal',
    stTodo: 'Up next',
    stDoing: 'Doing',
    stStuck: 'Stuck',
    stDone: 'Done',
    proofBtn: '+ Post proof',
    notifDefault: 'Off',
    notifGranted: 'Daily at',
    notifDenied: 'Blocked in browser',
    emptyFeed: 'Quiet here. Drop the first update.',
    postedToast: 'Posted — streak alive',
    groupCreated: 'Group added',
    icsDownloaded: 'Saved to calendar',
    camFallback: 'Tap Photos to use your phone camera',
    resetToast: 'Workspace reset',
    moodLabels: { auto: 'Auto (workload)', calm: 'Chill', smile: 'Good', focus: 'Locked in', tired: 'Sleepy', burnout: 'Burnout' },
    autoMoodNote: 'Expression updates automatically from your workload.',
    hairLabels: { short: 'Short', wavy: 'Wavy', bob: 'Bob', bun: 'Bun', curly: 'Curly' },
    accLabels: { none: 'None', glasses: 'Glasses', headphones: 'Headset', cap: 'Cap' },
  },
  id: {
    filterAll: 'Semua',
    filterFollowing: 'Mengikuti',
    filterGroup: 'Grup',
    followingWord: 'mengikuti',
    followersWord: 'pengikut',
    postsWord: 'update',
    groupsTitle: 'Grup',
    newGroup: '+ Baru',
    spinBtn: 'Undi',
    tasksLabel: 'Daftar tugas',
    addTaskPh: 'Tambah bagian tugas...',
    addBtn: 'Tambah',
    tasksTitle: 'Hari ini',
    dayStreak: 'hari streak',
    personalLabel: 'Punyaku',
    addPersonalPh: 'Lagi mau ngerjain apa?',
    dailyReminder: 'Pengingat harian',
    enableBtn: 'Aktifkan',
    characterLabel: 'Karakter kamu',
    liveLabel: 'Langsung kelihatan di grup',
    yourNamePh: 'Tulis namamu',
    nameLabel: 'Nama',
    skinLabel: 'Kulit',
    hairStyleLabel: 'Rambut',
    hairColorLabel: 'Warna rambut',
    outfitLabel: 'Outfit',
    moodLabel: 'Mood',
    accLabel: 'Aksesori',
    languageLabel: 'Bahasa',
    themeLabel: 'Tema',
    accountSettings: 'Akun & keamanan',
    signOutBtn: 'Keluar',
    signedInAs: 'Masuk sebagai',
    currentPass: 'Password saat ini',
    newPass: 'Password baru',
    savePass: 'Simpan password',
    passUpdated: 'Password diperbarui',
    authTagline: 'Bagi tugas kelompok, drop bukti singkat, jaga streak.',
    continueGoogle: 'Lanjut dengan Google',
    continuePhone: 'Lanjut dengan nomor HP',
    orLabel: 'atau',
    emailOrPhonePh: 'Email atau nomor HP',
    passwordPh: 'Password',
    continueEmail: 'Lanjut',
    skipAuth: 'Lihat-lihat dulu',
    obFocusTitle: 'Utamanya mau dipakai buat apa?',
    obFocusSub: 'Tampilan awal bakal kami sesuaikan.',
    focusGroups: 'Tugas kelompok',
    focusGroupsSub: 'Bagi tugas adil & lihat progres teman',
    focusStudy: 'Belajar harian',
    focusStudySub: 'Konsisten lewat bukti singkat',
    focusExams: 'Persiapan ujian',
    focusExamsSub: 'Deadline langsung masuk kalender',
    focusSide: 'Proyek sampingan',
    focusSideSub: 'Bagiin progres ke teman-teman',
    nextBtn: 'Lanjut',
    obCharTitle: 'Bikin karaktermu',
    obCharSub: 'Bakal muncul di feed & ruang kelompok.',
    startBtn: 'Mulai',
    editCharBtn: 'Edit karakter',
    settingsBtn: 'Pengaturan',
    myUpdatesTab: 'Update',
    repostsTab: 'Repost',
    bioLabel: 'Bio',
    doneBtn: 'Selesai',
    tagFriendsLabel: 'Tag teman',
    commentsTitle: 'Komentar',
    commentPh: 'Tulis komentar...',
    sendBtn: 'Kirim',
    repostedLabel: 'Kamu repost',
    noComments: 'Belum ada komentar.',
    emptyProfilePosts: 'Belum ada update.',
    emptyReposts: 'Belum ada repost.',
    continueBtn: 'Lanjut',
    pikoDoneTitle: 'Mantap, beres!',
    pikoDoneSub: 'Tim kamu makin dekat ke garis finish.',
    pikoAllDoneTitle: 'Proyek kelar!',
    pikoAllDoneSub: 'Semua tugas selesai. Waktunya istirahat.',
    pikoPostTitle: 'Update terkirim!',
    pikoPostSub: 'Bukti sudah live dan streak kamu aman.',
    splashTag: 'Janji kecil yang beneran dijalanin.',
    replayIntro: 'Putar ulang intro',
    privateTab: 'Privat',
    musicLabel: 'Lagu (Spotify)',
    privacyLabel: 'Visibilitas',
    defaultPrivacy: 'Privasi default',
    visPublic: 'Publik',
    visFollowers: 'Pengikut',
    visPrivate: 'Privat',
    styleLabel: 'Gaya karakter',
    bgLabel: 'Latar',
    openStudioBtn: 'Kamera & lainnya',
    shuffleBtn: 'Acak',
    tapToEnter: 'Ketuk di mana saja',
    glassesOpt: 'Kacamata',
    hatOpt: 'Ganti gaya',
    useRealPhoto: 'Foto asli',
    matchedSelfieMsg: 'Warna kulit & rambut disesuaikan ke template. Atur kacamata di bawah!',
    takeSelfieBtn: 'Foto langsung',
    fromGalleryBtn: 'Galeri',
    cancelBtn: 'Batal',
    selfieCreated: 'Potret diperbarui',
    allMonths: 'Semua',
    spotifyConnected: 'Terhubung',
    spotifyConnect: 'Hubungkan ›',
    emptyPrivate: 'Belum ada catatan privat.',
    drag3DHint: 'Geser untuk putar 360°',
    inviteFromFollowing: 'Dari teman yang kamu ikuti',
    inviteBtn: 'Undang',
    inviteTitle: 'Undang teman kelompok',
    inviteSub: 'Bagikan 1 link — teman langsung bisa lihat tugas sebelum daftar.',
    copyBtn: 'Salin',
    copiedToast: 'Link undangan disalin',
    shareWaBtn: 'Kirim ke WhatsApp',
    exportDeadlineBtn: 'Simpan deadline (.ics)',
    addMemberPh: 'Atau tambah nama teman...',
    memberAdded: 'Teman ditambahkan',
    nudgeBtn: 'Colek',
    nudgeSent: 'Colekan lembut terkirim',
    crossGroupLabel: 'Dari semua grupmu',
    openTasksSuffix: 'tugas masih menunggu',
    taskRemoved: 'Tugas dihapus',
    planBtn: 'Bagi otomatis',
    planTitle: 'Ubah brief jadi daftar tugas',
    planSub: 'Tempel deskripsi tugas atau upload PDF/TXT. Sistem merinci tugas, bobot kerja, dan membaginya adil dalam sekali putar.',
    uploadBriefBtn: 'Upload PDF / TXT',
    sampleBriefBtn: 'Pakai contoh brief',
    briefPh: 'Tempel instruksi tugas, daftar bab (Bab 1, Bab 2...), atau poin-poin di sini...',
    generatePlanBtn: 'Sarankan tugas & bobot',
    suggestedPlan: 'Saran pembagian',
    applyAndSpinBtn: 'Tambah & Spin Semua Adil',
    fairSpinSub: 'Membagi semua tugas sekaligus ke seluruh anggota secara seimbang berdasarkan bobot (Ringan / Sedang / Berat).',
    spinAllNow: 'Spin semua sekaligus',
    orSingleSpin: 'Atau spin 1 tugas saja',
    fairSpinDoneTitle: 'Terbagi adil!',
    fairSpinDoneSub: 'Beban kerja semua anggota seimbang. Gas mulai!',
    searchUsersPh: 'Cari nama atau @handle...',
    editPostTitle: 'Edit postingan',
    saveChangesBtn: 'Simpan perubahan',
    deletePostBtn: 'Hapus postingan',
    postUpdated: 'Postingan diperbarui',
    postDeleted: 'Postingan dihapus',
    noUsersFound: 'Belum ada pengguna ditemukan.',
    resetDemo: 'Hapus data lokal',
    navFeed: 'Feed',
    navGroups: 'Grup',
    navTasks: 'Hari ini',
    navYou: 'Kamu',
    postSheetTitle: 'Drop progres',
    whichTask: 'Bagian',
    camPrompt: 'Fotoin dikit hasil yang baru kelar',
    openCam: 'Kamera',
    snapBtn: 'Jepret',
    uploadBtn: 'Galeri',
    retakeBtn: 'Ulang',
    noteLabel: 'Cerita singkat',
    notePh: 'mis. akhirnya grafiknya masuk akal',
    linkLabel: 'Link (opsional)',
    postSubmit: 'Post & jaga streak',
    spinTitle: 'Biar roda yang milih',
    spinGo: 'Putar',
    newGroupTitle: 'Bikin grup baru',
    groupNameLabel: 'Nama proyek',
    courseLabel: 'Matkul / tag',
    dueLabel: 'Deadline',
    membersLabel: 'Teman (pisah koma)',
    createGroupBtn: 'Buat',
    notifTitle: 'Aktivitas',
    follow: 'Ikuti',
    followingBtn: 'Mengikuti',
    cheer: 'Keren',
    unassigned: 'Kosong',
    duePrefix: 'Deadline',
    gcal: 'Ke Kalender',
    stTodo: 'Nanti',
    stDoing: 'Jalan',
    stStuck: 'Macet',
    stDone: 'Beres',
    proofBtn: '+ Drop bukti',
    notifDefault: 'Mati',
    notifGranted: 'Tiap jam',
    notifDenied: 'Diblokir browser',
    emptyFeed: 'Masih sepi nih. Drop update pertama yuk.',
    postedToast: 'Ke-post — streak aman',
    groupCreated: 'Grup dibuat',
    icsDownloaded: 'Disimpan ke kalender',
    camFallback: 'Tekan Galeri buat buka kamera HP',
    resetToast: 'Tampilan direset',
    moodLabels: { auto: 'Auto (beban tugas)', calm: 'Santai', smile: 'Aman', focus: 'Fokus', tired: 'Ngantuk', burnout: 'Burnout' },
    autoMoodNote: 'Ekspresi wajah berubah otomatis mengikuti beban tugasmu.',
    hairLabels: { short: 'Pendek', wavy: 'Wavy', bob: 'Bob', bun: 'Cepol', curly: 'Keriting' },
    accLabels: { none: 'Polos', glasses: 'Kacamata', headphones: 'Headset', cap: 'Topi' },
  },
};

const SKINS = ['#F7D5BA', '#EAB996', '#D2976E', '#A86E4A', '#73482E'];
const HAIR_COLORS = ['#1E1D1B', '#4A3122', '#7E5134', '#B7966C', '#4B5563'];
const SHIRTS = ['#262624', '#4B5D73', '#4E6B5C', '#935648', '#C9C4B8', '#E54D2E'];
const BACKDROPS = ['#EFECE4', '#E8EFEA', '#E8ECF2', '#F3E9E6', '#ECE8F0'];
const HAIR_STYLES = ['short', 'wavy', 'bob', 'bun', 'curly'];
const MOODS = ['auto', 'calm', 'smile', 'focus', 'tired', 'burnout'];
const ACCESSORIES = ['none', 'glasses', 'headphones', 'cap'];

const DEFAULT_STATE = {
  lang: 'en',
  theme: 'light',
  defaultPrivacy: 'public',
  spotifyConnected: false,
  selectedProfileMonth: 'all',
  signedIn: false,
  onboarded: false,
  focus: 'groups',
  accountEmail: '',
  userId: 'u_me',
  streak: 0,
  postedToday: false,
  followersCount: 0,
  reminderTime: '20:00',
  activeTab: 'feed',
  activeProfileTab: 'posts',
  activeGroupId: null,
  feedFilter: 'all',
  bio: '',
  seenStories: {},
  members: [
    {
      id: 'u_me',
      name: '',
      handle: '@me',
      following: true,
      avatar: { style: 'adventurer', seed: 'pakt_new', bg: '#EFECE4', glasses: false },
    },
  ],
  groups: [],
  personalTasks: [],
  posts: [],
  notifications: [],
};

function clone(o) { return JSON.parse(JSON.stringify(o)); }

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...clone(DEFAULT_STATE), ...JSON.parse(raw) } : clone(DEFAULT_STATE);
  } catch {
    return clone(DEFAULT_STATE);
  }
}

let state = loadState();
let capturedImg = null;
let camStream = null;
let camFacing = 'environment';
let dualCamMode = true;
let wheelAngle = 0;
let spinning = false;
let svgSeq = 0;
let activeCommentPostId = null;
let selectedTagIds = [];
let selectedPostPrivacy = 'public';
let lastRawSelfie = null;
let selectedSelfieFilter = 'ink';
let selfieStream = null;
let activeGroupTaskFilter = 'all';
let lastTapTime = 0;
let pendingPlanTasks = [];
let expandedTaskIds = new Set();
let pendingBriefPdf = null;
let briefInputMode = 'text';
let editingPostId = null;
let editingPostPrivacy = 'public';
let viewingStoryUserId = null;
let viewingStoryIdx = 0;
let viewingStoryTimer = null;
let viewingProfileUserId = null;

function stopSelfieCam() {
  if (selfieStream) {
    selfieStream.getTracks().forEach((tr) => tr.stop());
    selfieStream = null;
  }
  const vid = document.getElementById('selfieVideo');
  if (vid) vid.srcObject = null;
  const wrap = document.getElementById('selfieLiveWrap');
  if (wrap) wrap.style.display = 'none';
}

const t = (key) => (I18N[state.lang] && I18N[state.lang][key]) || I18N.en[key] || key;
const save = () => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    toast(state.lang === 'id' ? 'Penyimpanan penuh — hapus beberapa foto lama' : 'Storage full — try smaller photos');
  }
  if (typeof window.__paktSync === 'function') window.__paktSync(state);
};
const getMember = (id) => {
  if (!id) return state.members[0];
  if (id === 'u_me') return state.members.find((m) => m.id === state.userId || m.id === 'u_me') || state.members[0];
  const found = state.members.find((m) => m.id === id);
  if (found) return found;
  return {
    id,
    name: 'Member',
    handle: '@member',
    following: false,
    avatar: state.members[0]?.avatar || { style: 'adventurer', seed: id, bg: '#F4F3EF' },
  };
};
const getMe = () => getMember(state.userId);
const activeGroupsList = () => state.groups.filter((g) => !g.archived);
const getGroup = () => {
  const active = activeGroupsList();
  return active.find((g) => g.id === state.activeGroupId) || active[0] || null;
};
const isMyTaskOwner = (ownerId) => Boolean(ownerId) && (ownerId === state.userId || ownerId === 'u_me' || (window.paktFirebase?.auth?.currentUser?.uid && ownerId === window.paktFirebase.auth.currentUser.uid));
function dedupeMemberIds(ids = []) {
  const uid = window.paktFirebase?.auth?.currentUser?.uid || state.userId;
  const seenIds = new Set();
  const seenHandles = new Set();
  const out = [];
  ids.forEach((rawId) => {
    const id = rawId === 'u_me' && uid ? uid : rawId;
    if (!id || seenIds.has(id)) return;
    const m = getMember(id);
    const hKey = m?.handle && m.handle !== '@member' ? m.handle.toLowerCase() : id;
    if (seenHandles.has(hKey)) return;
    seenIds.add(id);
    seenHandles.add(hKey);
    out.push(id);
  });
  return out;
}

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.href;
  } catch {}
  return '';
}

function safeImageSrc(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s)) return s;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' && !/["'<>\s]/.test(parsed.href)) return parsed.href;
  } catch {}
  return '';
}

function localDateIso(d = new Date()) {
  const dt = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(dt.getTime())) return localDateIso(new Date());
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toast(msg, undoFn = null) {
  const el = document.getElementById('toast');
  if (!el) return;
  clearTimeout(toast._id);
  if (typeof undoFn === 'function') {
    el.classList.add('has-undo');
    el.innerHTML = `<span>${esc(msg)}</span><button type="button" class="toast-undo-btn">${state.lang === 'id' ? 'Urungkan' : 'Undo'}</button>`;
    const btn = el.querySelector('.toast-undo-btn');
    if (btn) {
      btn.addEventListener('click', () => {
        undoFn();
        el.classList.remove('show', 'has-undo');
      }, { once: true });
    }
    el.classList.add('show');
    toast._id = setTimeout(() => el.classList.remove('show', 'has-undo'), 5500);
    return;
  }
  el.classList.remove('has-undo');
  el.textContent = msg;
  el.classList.add('show');
  toast._id = setTimeout(() => el.classList.remove('show'), 2200);
}

function applyI18n() {
  document.documentElement.lang = state.lang;
  document.getElementById('quickLangBtn').textContent = state.lang.toUpperCase();
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
  document.querySelectorAll('[data-set-lang]').forEach((el) => {
    el.classList.toggle('active', el.dataset.setLang === state.lang);
  });
}

/* Smart Brief Parser (Text/TXT/PDF fallback) → Drafts weighted tasks with scope notes */
function guessWeight(title) {
  const s = title.toLowerCase();
  if (/bab 2|bab 3|bab 4|chapter 2|chapter 3|analysis|analisis|prototype|build|implement|research|riset|data|coding|survey|wawancara|interview|essay|report|laporan/.test(s)) {
    return { level: 'heavy', pts: 3, label: state.lang === 'id' ? 'Berat · 3' : 'Heavy · 3', cls: 'w-heavy' };
  }
  if (/slide|deck|design|desain|intro|bab 1|chapter 1|summary|ringkas|review|edit|test|demo|script|naskah/.test(s)) {
    return { level: 'med', pts: 2, label: state.lang === 'id' ? 'Sedang · 2' : 'Med · 2', cls: 'w-med' };
  }
  return { level: 'light', pts: 1, label: state.lang === 'id' ? 'Ringan · 1' : 'Light · 1', cls: 'w-light' };
}

/* Smart Sub-step Generator (turns a chapter/bab into actionable sub-bab roadmap!) */
function draftSubtasks(title, level = 'med') {
  const s = title.toLowerCase();
  const isId = state.lang === 'id';
  if (/wawancara|interview|riset|research|survey/.test(s)) {
    return isId
      ? ['Susun daftar pertanyaan', 'Kumpulkan responden', 'Rangkum temuan utama']
      : ['Draft interview questions', 'Talk to participants', 'Summarize key insights'];
  }
  if (/slide|deck|presentasi/.test(s)) {
    return isId
      ? ['Buat kerangka alur slide', 'Isi poin & visual utama', 'Rapikan font & cek typo']
      : ['Outline slide flow', 'Drop key points & visuals', 'Polish layout & typos'];
  }
  if (/prototype|build|coding|implement|desain|design/.test(s)) {
    return isId
      ? ['Sketsa alur / wireframe', 'Kerjakan fitur inti', 'Tes di HP & rapikan bug']
      : ['Sketch core flow', 'Build main part', 'Test & fix rough edges'];
  }
  if (level === 'heavy') {
    return isId
      ? ['Kumpulkan referensi & data', 'Tulis draf inti bab ini', 'Review bareng sebelum final']
      : ['Gather references & data', 'Draft core section', 'Quick team review'];
  }
  return isId
    ? ['Siapkan bahan yang dibutuhkan', 'Kerjakan poin utama', 'Cek akhir & tandai beres']
    : ['Gather what you need', 'Complete main part', 'Final check before wrap'];
}

function parseBriefToTasks(rawText) {
  const lines = rawText
    .split(/\r?\n|(?:\s*[•–]\s+)/)
    .map((l) => l.replace(/^(\d+[\.\)]\s*|[-*]\s*)/, '').trim())
    .filter((l) => l.length >= 6);

  const unique = [];
  const seen = new Set();
  lines.forEach((l) => {
    const clean = l.replace(/\.$/, '').slice(0, 72);
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      const w = guessWeight(clean);
      const note = w.level === 'heavy'
        ? (state.lang === 'id' ? 'Kerjakan inti & data pendukung; koordinasi sebelum final.' : 'Own core section & supporting data; sync before finalizing.')
        : w.level === 'med'
          ? (state.lang === 'id' ? 'Rapikan alur & visual sesuai hasil bagian utama.' : 'Draft structure & visuals aligned with core sections.')
          : (state.lang === 'id' ? 'Cek format akhir, link, dan kesiapan kumpul.' : 'Double-check formatting, links & submission readiness.');
      unique.push({
        title: clean,
        pts: w.pts,
        level: w.level,
        note,
        subtasks: draftSubtasks(clean, w.level).map((st, idx) => ({ id: `st_${Date.now()}_${idx}`, title: st, done: false })),
      });
    }
  });
  return unique.slice(0, 8);
}

/* Greedy Weighted Fair Spin All (assigns heaviest tasks first to lowest-load member!) */
function runFairSpinAll(group) {
  const members = [...group.memberIds];
  if (!members.length || !group.tasks.length) return {};

  const load = {};
  const buckets = {};
  members.forEach((id) => { load[id] = 0; buckets[id] = []; });

  // Shuffle tasks slightly within same weight so each spin feels fresh & fair
  const sorted = [...group.tasks].sort((a, b) => ((b.pts || 2) - (a.pts || 2)) || (Math.random() - 0.5));
  sorted.forEach((tk) => {
    // Pick member with lowest current load (break ties randomly)
    const minLoad = Math.min(...members.map((id) => load[id]));
    const candidates = members.filter((id) => load[id] === minLoad);
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    tk.ownerId = chosen;
    if (tk.status === 'todo') tk.status = 'doing';
    load[chosen] += tk.pts || 2;
    buckets[chosen].push(tk);
  });

  return { load, buckets };
}

function renderFairSummary(group) {
  const el = document.getElementById('fairSpinResultList');
  if (!el) return;
  el.innerHTML = group.memberIds
    .map((id) => {
      const m = getMember(id);
      const tasks = group.tasks.filter((tk) => tk.ownerId === id);
      const pts = tasks.reduce((s, tk) => s + (tk.pts || 2), 0);
      const names = tasks.length ? tasks.map((tk) => tk.title).join(', ') : '—';
      return `<div class="fair-member-row">
                <div style="min-width:0">
                  <div class="plan-card-title">${esc(m.name)}</div>
                  <div class="fair-member-tasks">${esc(names)}</div>
                </div>
                <span class="fair-pts-badge">${pts} pts</span>
              </div>`;
    })
    .join('');
}

function renderPlanPreview() {
  const wrap = document.getElementById('planPreviewWrap');
  const list = document.getElementById('planPreviewList');
  if (!pendingPlanTasks.length) { wrap.style.display = 'none'; return; }
  wrap.style.display = 'block';
  const total = pendingPlanTasks.reduce((s, x) => s + x.pts, 0);
  document.getElementById('planTotalPts').textContent = `${total} pts`;
  list.innerHTML = pendingPlanTasks
    .map((tk, idx) => {
      const cls = tk.level === 'heavy' ? 'w-heavy' : tk.level === 'med' ? 'w-med' : 'w-light';
      const lbl = tk.level === 'heavy' ? 'Heavy · 3' : tk.level === 'med' ? 'Med · 2' : 'Light · 1';
      const subPreview = (tk.subtasks || []).length
        ? `<div class="plan-sub-list">${tk.subtasks.map((s) => `<div class="plan-sub-row"><span>· ${esc(s.title)}</span>${s.due ? `<span class="subtask-due">${shortDate(`${s.due}T18:00`)}</span>` : ''}</div>`).join('')}</div>`
        : '';
      return `<div class="plan-card">
                <div class="plan-card-top">
                  <span class="plan-card-title">${esc(tk.title)}</span>
                  <div style="display:flex;align-items:center;gap:4px;flex-shrink:0">
                    ${tk.due ? `<span class="milestone-due-pill">${shortDate(`${tk.due}T18:00`)}</span>` : ''}
                    <span class="weight-pill ${cls}">${lbl}</span>
                    <button class="plan-card-del" data-del-plan="${idx}" type="button" aria-label="Remove task">×</button>
                  </div>
                </div>
                <div class="plan-desc">${esc(tk.note)}</div>
                ${subPreview}
              </div>`;
    })
    .join('');
}

/* Brand Mascot: Piko — Cute Ember Shiba / Red-Panda Pocket Buddy */
function pikoSVG(mood = 'idle') {
  const id = `pk_${Math.random().toString(36).slice(2, 7)}`;
  const earTiltL = mood === 'worried' ? 'rotate(-20 30 30)' : '';
  const earTiltR = mood === 'worried' ? 'rotate(20 70 30)' : '';
  const furMain = mood === 'worried' ? '#D1896E' : '#E86A3C';
  const furDark = mood === 'worried' ? '#A8674E' : '#C44721';

  let eyes = `
    <g class="av-eyes">
      <ellipse cx="38" cy="52" rx="4.4" ry="4.8" fill="#1F1916"/>
      <circle cx="39.5" cy="50.2" r="1.6" fill="#fff"/>
      <circle cx="36.8" cy="53.5" r="0.8" fill="#fff" opacity="0.7"/>
      <ellipse cx="62" cy="52" rx="4.4" ry="4.8" fill="#1F1916"/>
      <circle cx="63.5" cy="50.2" r="1.6" fill="#fff"/>
      <circle cx="60.8" cy="53.5" r="0.8" fill="#fff" opacity="0.7"/>
    </g>`;
  let mouth = `<path d="M46 61 Q50 64.5 54 61" fill="none" stroke="#1F1916" stroke-width="2.1" stroke-linecap="round"/>`;
  let extras = '';

  if (mood === 'happy') {
    eyes = `
      <path d="M33 53 Q38 46.5 43 53" fill="none" stroke="#1F1916" stroke-width="3" stroke-linecap="round"/>
      <path d="M57 53 Q62 46.5 67 53" fill="none" stroke="#1F1916" stroke-width="3" stroke-linecap="round"/>`;
    mouth = `<path d="M44 60 Q50 69 56 60 Z" fill="#1F1916"/><ellipse cx="50" cy="64" rx="3.4" ry="1.8" fill="#FF8C8C"/>`;
    extras = `
      <path d="M12 24 L14 18 L16 24 L22 26 L16 28 L14 34 L12 28 L6 26 Z" fill="#FFB347"/>
      <path d="M84 20 L85.5 15 L87 20 L92 21.5 L87 23 L85.5 28 L84 23 L79 21.5 Z" fill="#FFB347"/>`;
  } else if (mood === 'worried') {
    eyes = `
      <circle cx="38" cy="54" r="3.8" fill="#1F1916"/>
      <circle cx="39.2" cy="52.7" r="1.2" fill="#fff"/>
      <circle cx="62" cy="54" r="3.8" fill="#1F1916"/>
      <circle cx="63.2" cy="52.7" r="1.2" fill="#fff"/>
      <line x1="32" y1="45" x2="41" y2="48" stroke="#1F1916" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="68" y1="45" x2="59" y2="48" stroke="#1F1916" stroke-width="2.2" stroke-linecap="round"/>`;
    mouth = `<path d="M46 63 Q50 60 54 63" fill="none" stroke="#1F1916" stroke-width="2.1" stroke-linecap="round"/>`;
    extras = `<path d="M77 41 Q82 47 77 51 Q72 47 77 41 Z" fill="#7EC8E3"/>`;
  }

  return `
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <radialGradient id="${id}" cx="45%" cy="32%" r="72%">
          <stop offset="0%" stop-color="#FF9B6B"/>
          <stop offset="55%" stop-color="${furMain}"/>
          <stop offset="100%" stop-color="${furDark}"/>
        </radialGradient>
      </defs>
      ${extras}
      <!-- Soft shadow -->
      <ellipse cx="50" cy="91" rx="22" ry="4.5" fill="rgba(0,0,0,0.12)"/>
      <!-- Fluffy swishing tail -->
      <g class="piko-tail">
        <path d="M70 76 Q90 70 86 52 Q78 52 72 64 Z" fill="url(#${id})"/>
        <ellipse cx="83.5" cy="54" rx="4.5" ry="3.5" fill="#FFF7EC"/>
      </g>
      <!-- Pointy cute ears -->
      <g transform="${earTiltL}">
        <path d="M21 44 L23 14 L44 30 Z" fill="url(#${id})"/>
        <path d="M26 39 L27 21 L39 31 Z" fill="#FFE0D1"/>
      </g>
      <g transform="${earTiltR}">
        <path d="M79 44 L77 14 L56 30 Z" fill="url(#${id})"/>
        <path d="M74 39 L73 21 L61 31 Z" fill="#FFE0D1"/>
      </g>
      <!-- Little body -->
      <ellipse cx="50" cy="77" rx="20" ry="13" fill="url(#${id})"/>
      <ellipse cx="50" cy="79" rx="11" ry="8.5" fill="#FFF7EC"/>
      <!-- Little paws -->
      <ellipse cx="38" cy="87" rx="6.5" ry="4" fill="#FFF7EC"/>
      <ellipse cx="62" cy="87" rx="6.5" ry="4" fill="#FFF7EC"/>
      <!-- Fluffy head -->
      <ellipse cx="50" cy="51" rx="30" ry="26" fill="url(#${id})"/>
      <!-- Cream cheek / muzzle mask -->
      <path d="M22 57 Q34 49 50 56 Q66 49 78 57 Q74 74 50 74 Q26 74 22 57 Z" fill="#FFF7EC"/>
      <!-- Cute shiba eyebrow dots -->
      <ellipse cx="39" cy="41.5" rx="3.4" ry="2" fill="#FFF7EC" opacity="0.9"/>
      <ellipse cx="61" cy="41.5" rx="3.4" ry="2" fill="#FFF7EC" opacity="0.9"/>
      <!-- Rosy cheeks -->
      <ellipse cx="30" cy="58.5" rx="4.8" ry="2.6" fill="#FF8C8C" opacity="0.45"/>
      <ellipse cx="70" cy="58.5" rx="4.8" ry="2.6" fill="#FF8C8C" opacity="0.45"/>
      <!-- Tiny nose -->
      <ellipse cx="50" cy="57" rx="3.2" ry="2.2" fill="#1F1916"/>
      ${eyes}
      ${mouth}
    </svg>`;
}

function triggerCelebrate(title, sub) {
  document.getElementById('pikoCelebrateSvg').innerHTML = pikoSVG('happy');
  document.getElementById('celebrateTitle').textContent = title;
  document.getElementById('celebrateSub').textContent = sub;
  document.getElementById('celebrateStreakVal').textContent = state.streak;
  document.getElementById('celebrateOverlay').classList.add('open');

  const canvas = document.getElementById('confettiFx');
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const cols = ['#E54D2E', '#FFB347', '#1B7A58', '#F7D5BA', '#FFFFFF'];
  const pieces = Array.from({ length: 52 }, () => ({
    x: canvas.width / 2,
    y: canvas.height / 2 - 40,
    vx: (Math.random() - 0.5) * 14,
    vy: Math.random() * -11 - 4,
    s: Math.random() * 7 + 4,
    c: cols[Math.floor(Math.random() * cols.length)],
    r: Math.random() * 360,
    life: 1,
  }));
  function step() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = false;
    pieces.forEach((p) => {
      if (p.life <= 0) return;
      alive = true;
      p.x += p.vx; p.y += p.vy; p.vy += 0.34; p.r += 7; p.life -= 0.015;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((p.r * Math.PI) / 180);
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.65);
      ctx.restore();
    });
    if (alive) requestAnimationFrame(step);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  requestAnimationFrame(step);
}

function computeWorkloadMood(memberId) {
  const openTasks = state.groups.flatMap((g) => g.tasks).filter((tk) => tk.ownerId === memberId && tk.status !== 'done');
  const hasStuck = openTasks.some((tk) => tk.status === 'stuck');
  if (hasStuck || openTasks.length >= 3) return 'burnout';
  if (openTasks.length === 0) return 'smile';
  if (openTasks.length >= 2) return 'focus';
  return 'calm';
}

function avatarWithWorkload(member) {
  return `<img class="av-photo-img" src="${avatarImgUrl(member)}" alt="${esc(member.name)}" loading="lazy" />`;
}

/* Soft-Shaded 2.5D Human Character Avatar */
function humanSVG(av = {}) {
  svgSeq += 1;
  const uid = `av${svgSeq}`;
  const {
    skin = '#EAB996',
    hair = 'short',
    hairColor = '#1E1D1B',
    shirt = '#262624',
    mood = 'calm',
    acc = 'none',
    bg = '#EFECE4',
  } = av;
  const ink = '#1F1B18';

  let back = '';
  if (hair === 'bob') {
    back = `<path d="M23 44 C21 16 79 16 77 44 L81 74 C72 79 62 78 59 68 L41 68 C38 78 28 79 19 74 Z" fill="${hairColor}"/>
            <path d="M23 44 C22 25 38 18 50 18 L50 70 C36 74 26 75 19 74 Z" fill="rgba(0,0,0,0.08)"/>`;
  } else if (hair === 'bun') {
    back = `<ellipse cx="50" cy="15" rx="11.5" ry="10.5" fill="${hairColor}"/>
            <ellipse cx="47" cy="11.5" rx="4.5" ry="2.2" fill="rgba(255,255,255,0.16)"/>
            <path d="M28 44 C28 21 72 21 72 44 Z" fill="${hairColor}"/>`;
  } else if (hair === 'wavy') {
    back = `<path d="M22 46 C19 16 81 16 78 46 Q83 61 76 74 Q69 78 65 65 L35 65 Q31 78 24 74 Q17 61 22 46 Z" fill="${hairColor}"/>`;
  } else if (hair === 'curly') {
    back = `<circle cx="30" cy="30" r="12" fill="${hairColor}"/>
            <circle cx="50" cy="21" r="14" fill="${hairColor}"/>
            <circle cx="70" cy="30" r="12" fill="${hairColor}"/>
            <circle cx="25" cy="45" r="9.5" fill="${hairColor}"/>
            <circle cx="75" cy="45" r="9.5" fill="${hairColor}"/>
            <circle cx="44" cy="15" r="4" fill="rgba(255,255,255,0.1)"/>`;
  }

  let front = '';
  if (hair === 'short') {
    front = `<path d="M27 42 C27 17 73 17 73 42 C68 33 58 31 48 35 C40 38 33 35 27 42 Z" fill="${hairColor}"/>
             <path d="M35 26 Q50 18 65 26" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="3" stroke-linecap="round"/>`;
  } else if (hair === 'curly') {
    front = `<path d="M29 39 C35 27 65 27 71 39 C64 33 57 35 50 37 C43 35 36 33 29 39 Z" fill="${hairColor}"/>`;
  } else {
    front = `<path d="M27 41 C29 20 71 20 73 41 C65 32 55 33 48 37 C41 33 33 34 27 41 Z" fill="${hairColor}"/>
             <path d="M36 27 Q49 21 63 27" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="2.6" stroke-linecap="round"/>`;
  }

  // Glossy eyes with catchlights + brows
  let eyes = `
    <g class="av-eyes">
      <ellipse cx="41" cy="49" rx="2.6" ry="3" fill="${ink}"/>
      <circle cx="42" cy="47.8" r="0.95" fill="#fff"/>
      <ellipse cx="59" cy="49" rx="2.6" ry="3" fill="${ink}"/>
      <circle cx="60" cy="47.8" r="0.95" fill="#fff"/>
    </g>`;
  let brows = `
    <path d="M36.5 42.5 Q41 40.8 45.2 42.5" fill="none" stroke="${hairColor}" stroke-width="1.9" stroke-linecap="round"/>
    <path d="M54.8 42.5 Q59 40.8 63.5 42.5" fill="none" stroke="${hairColor}" stroke-width="1.9" stroke-linecap="round"/>`;
  let mouth = `<path d="M46 59.5 Q50 62.5 54 59.5" fill="none" stroke="#6E3B32" stroke-width="2" stroke-linecap="round"/>`;

  if (mood === 'smile') {
    mouth = `<path d="M43.5 58.5 Q50 65 56.5 58.5" fill="#FFFFFF" stroke="#6E3B32" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
  } else if (mood === 'focus') {
    brows = `
      <line x1="36.5" y1="42" x2="45" y2="44" stroke="${hairColor}" stroke-width="2" stroke-linecap="round"/>
      <line x1="63.5" y1="42" x2="55" y2="44" stroke="${hairColor}" stroke-width="2" stroke-linecap="round"/>`;
    mouth = `<line x1="46.5" y1="60" x2="53.5" y2="60" stroke="#6E3B32" stroke-width="2" stroke-linecap="round"/>`;
  } else if (mood === 'tired') {
    eyes = `
      <path d="M37.5 49.5 Q41 52 44.5 49.5" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>
      <path d="M55.5 49.5 Q59 52 62.5 49.5" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>`;
    mouth = `<path d="M46.5 61 Q50 58.8 53.5 61" fill="none" stroke="#6E3B32" stroke-width="1.9" stroke-linecap="round"/>`;
  } else if (mood === 'burnout') {
    brows = `
      <line x1="35" y1="44" x2="44" y2="41.5" stroke="${hairColor}" stroke-width="2" stroke-linecap="round"/>
      <line x1="65" y1="44" x2="56" y2="41.5" stroke="${hairColor}" stroke-width="2" stroke-linecap="round"/>`;
    eyes = `
      <ellipse cx="41" cy="52" rx="4.2" ry="1.4" fill="#9A8882" opacity="0.45"/>
      <ellipse cx="59" cy="52" rx="4.2" ry="1.4" fill="#9A8882" opacity="0.45"/>
      <circle cx="41" cy="49" r="2.2" fill="${ink}"/>
      <circle cx="59" cy="49" r="2.2" fill="${ink}"/>
      <path d="M68 37 Q72 43 68 46 Q64 43 68 37 Z" fill="#7EC8E3"/>`;
    mouth = `<path d="M44 61 Q47 59 50 61 Q53 63 56 61" fill="none" stroke="#6E3B32" stroke-width="2" stroke-linecap="round"/>`;
  }

  let accSvg = '';
  if (acc === 'glasses') {
    accSvg = `
      <circle cx="41" cy="49" r="8" fill="rgba(255,255,255,0.18)" stroke="#232220" stroke-width="2"/>
      <circle cx="59" cy="49" r="8" fill="rgba(255,255,255,0.18)" stroke="#232220" stroke-width="2"/>
      <line x1="49" y1="49" x2="51" y2="49" stroke="#232220" stroke-width="2"/>
      <path d="M36 45 L39 44" stroke="rgba(255,255,255,0.75)" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M54 45 L57 44" stroke="rgba(255,255,255,0.75)" stroke-width="1.4" stroke-linecap="round"/>`;
  } else if (acc === 'headphones') {
    accSvg = `
      <path d="M24 49 C24 19 76 19 76 49" fill="none" stroke="#2A2927" stroke-width="4.5" stroke-linecap="round"/>
      <rect x="19" y="44" width="8.5" height="16" rx="4" fill="#2A2927"/>
      <rect x="21" y="47" width="2" height="10" rx="1" fill="rgba(255,255,255,0.2)"/>
      <rect x="72.5" y="44" width="8.5" height="16" rx="4" fill="#2A2927"/>`;
  } else if (acc === 'cap') {
    accSvg = `
      <path d="M26 36 C26 17 74 17 74 36 Z" fill="#2F2E2B"/>
      <path d="M36 22 Q50 17 64 22" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="2"/>
      <path d="M25 35 L79 35 C80 39 75 41 67 41 L26 38.5 Z" fill="#181817"/>`;
  }

  return `
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <radialGradient id="${uid}_bg" cx="50%" cy="32%" r="72%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.55"/>
          <stop offset="100%" stop-color="${bg}"/>
        </radialGradient>
        <radialGradient id="${uid}_skin" cx="42%" cy="34%" r="70%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.24"/>
          <stop offset="48%" stop-color="${skin}"/>
          <stop offset="100%" stop-color="rgba(85,42,22,0.16)"/>
        </radialGradient>
        <linearGradient id="${uid}_shirt" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${shirt}"/>
          <stop offset="100%" stop-color="#141413" stop-opacity="0.22"/>
        </linearGradient>
      </defs>
      <rect width="100" height="100" fill="${bg}"/>
      <rect width="100" height="100" fill="url(#${uid}_bg)"/>
      <circle cx="50" cy="48" r="37" fill="rgba(255,255,255,0.38)"/>
      ${back}
      <!-- Hoodie / Outfit with collar depth & drawstrings -->
      <path d="M13 102 C16 76 33 71 50 71 C67 71 84 76 87 102 Z" fill="url(#${uid}_shirt)"/>
      <path d="M36 73 Q50 86 64 73" fill="none" stroke="rgba(0,0,0,0.22)" stroke-width="3" stroke-linecap="round"/>
      <line x1="44" y1="81" x2="43" y2="95" stroke="rgba(255,255,255,0.58)" stroke-width="1.6" stroke-linecap="round"/>
      <line x1="56" y1="81" x2="57" y2="95" stroke="rgba(255,255,255,0.58)" stroke-width="1.6" stroke-linecap="round"/>
      <!-- Neck + cast shadow -->
      <rect x="42.5" y="61" width="15" height="15" rx="5" fill="${skin}"/>
      <ellipse cx="50" cy="65.5" rx="8.5" ry="4.5" fill="rgba(70,35,18,0.16)"/>
      <!-- Ears -->
      <circle cx="29" cy="50" r="5" fill="${skin}"/>
      <circle cx="71" cy="50" r="5" fill="${skin}"/>
      <!-- Head -->
      <rect x="29" y="25" width="42" height="43" rx="20" fill="${skin}"/>
      <rect x="29" y="25" width="42" height="43" rx="20" fill="url(#${uid}_skin)"/>
      <!-- Soft blush -->
      <ellipse cx="36.5" cy="55.5" rx="4.2" ry="2.2" fill="#E87A7A" opacity="0.22"/>
      <ellipse cx="63.5" cy="55.5" rx="4.2" ry="2.2" fill="#E87A7A" opacity="0.22"/>
      <!-- Nose -->
      <path d="M50 51 L48.8 55.2 Q50 56.2 51.8 55.4" fill="none" stroke="rgba(85,40,20,0.28)" stroke-width="1.5" stroke-linecap="round"/>
      ${brows}
      ${eyes}
      ${mouth}
      ${front}
      ${accSvg}
    </svg>`;
}

/* Calendar helpers */
function gcalFmt(d) { return d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'; }
function gcalUrl(title, due, details = '') {
  const s = due ? new Date(due) : new Date(Date.now() + 86400000);
  const e = new Date(s.getTime() + 3600000);
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${gcalFmt(s)}/${gcalFmt(e)}`, details })}`;
}
function exportIcs(title, due, desc = '') {
  const s = due ? new Date(due) : new Date(Date.now() + 86400000);
  const e = new Date(s.getTime() + 3600000);
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bareng//EN', 'BEGIN:VEVENT', `UID:${Date.now()}@bareng`, `DTSTAMP:${gcalFmt(new Date())}`, `DTSTART:${gcalFmt(s)}`, `DTEND:${gcalFmt(e)}`, `SUMMARY:${title}`, `DESCRIPTION:${desc}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
  a.click();
  URL.revokeObjectURL(url);
  toast(t('icsDownloaded'));
}
function shortDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(state.lang === 'id' ? 'id-ID' : 'en-US', { month: 'short', day: 'numeric' });
}

function memberStatusInGroup(group, memberId) {
  const tasks = group.tasks.filter((x) => x.ownerId === memberId);
  if (!tasks.length) return 'todo';
  if (tasks.some((x) => x.status === 'stuck')) return 'stuck';
  if (tasks.every((x) => x.status === 'done')) return 'done';
  return 'doing';
}

/* Quiet Contextual Notes + Minimal Native-Style Guide Sheet */
const TIPS_STORAGE_KEY = 'showd_tips_seen_v1';
const TOUR_STORAGE_KEY = 'showd_tour_done_v1';
const SECTION_TIPS = {
  feed: {
    step: 0,
    en: 'Friends you follow appear here. Check Explore for more.',
    id: 'Postingan teman yang kamu follow ada di sini.',
  },
  groups: {
    step: 2,
    en: 'Add a group, share the link, or split a PDF brief.',
    id: 'Buat grup, bagikan link, atau bagi tugas dari PDF.',
  },
  tasks: {
    step: 3,
    en: 'Your group and personal deadlines, all in one place.',
    id: 'Semua deadline grup & pribadi ngumpul di sini.',
  },
  you: {
    step: 4,
    en: 'Tap your @handle to copy your ID.',
    id: 'Ketuk @handle buat salin ID unikmu.',
  },
};

const TOUR_STEPS = [
  {
    tab: 'feed',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    title: { en: 'Quiet feed', id: 'Feed tenang' },
    desc: {
      en: 'Only people you follow show up here. Orange rings mean new updates you haven\'t seen yet.',
      id: 'Hanya teman yang kamu follow muncul di sini. Lingkaran oranye artinya update baru belum dibuka.',
    },
  },
  {
    tab: 'feed',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><line x1="12" y1="5" x2="12" y2="19"/></svg>',
    title: { en: '1:1 Dual Cam', id: 'Dual Cam 1:1' },
    desc: {
      en: 'Tap + to snap front and back camera side by side, link a task, and drop proof.',
      id: 'Ketuk + buat foto depan & belakang berdampingan, kaitkan tugas, lalu posting.',
    },
  },
  {
    tab: 'groups',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    title: { en: 'Split group work', id: 'Bagi tugas grup' },
    desc: {
      en: 'Share an invite link, then paste instructions or upload a PDF to split tasks fairly.',
      id: 'Bagikan link invite, lalu tempel teks atau upload PDF buat bagi tugas otomatis.',
    },
  },
  {
    tab: 'tasks',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="3"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
    title: { en: 'Stay ahead', id: 'Nggak mepet deadline' },
    desc: {
      en: 'All your milestones live in Today. Export deadlines as .ics or sync Google Calendar.',
      id: 'Semua target ada di Today. Export deadline jadi .ics atau sambungkan Google Calendar.',
    },
  },
  {
    tab: 'you',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 5-6 8-6s6.5 2 8 6"/></svg>',
    title: { en: 'Share your ID', id: 'Bagikan ID unik' },
    desc: {
      en: 'Tap your @handle on You to copy it. Open any post to check viewers, reply, or share to Story.',
      id: 'Ketuk @handle di profil buat salin ID. Buka postingan untuk cek penonton, balas, atau share Story.',
    },
  },
];

let activeTourIdx = 0;

function renderTourStep() {
  const ov = document.getElementById('tourOverlay');
  const s = TOUR_STEPS[activeTourIdx];
  if (!ov || !s) return;
  const lang = state.lang === 'id' ? 'id' : 'en';
  const dotsWrap = document.getElementById('tourDots');
  if (dotsWrap) {
    dotsWrap.innerHTML = TOUR_STEPS.map((_, i) => `<span class="tour-dot ${i === activeTourIdx ? 'active' : ''}"></span>`).join('');
  }
  document.getElementById('tourVisual').innerHTML = s.icon;
  document.getElementById('tourTitle').textContent = s.title[lang];
  document.getElementById('tourDesc').textContent = s.desc[lang];
  document.getElementById('tourSkipBtn').textContent = lang === 'id' ? 'Lewati' : 'Skip';
  const backBtn = document.getElementById('tourBackBtn');
  backBtn.textContent = lang === 'id' ? 'Kembali' : 'Back';
  backBtn.style.visibility = activeTourIdx === 0 ? 'hidden' : 'visible';
  const nextBtn = document.getElementById('tourNextBtn');
  nextBtn.textContent = activeTourIdx === TOUR_STEPS.length - 1
    ? (lang === 'id' ? 'Selesai' : 'Done')
    : (lang === 'id' ? 'Lanjut' : 'Next');
}

function startGuidedTour(startIdx = 0) {
  activeTourIdx = Math.max(0, Math.min(TOUR_STEPS.length - 1, startIdx));
  const ov = document.getElementById('tourOverlay');
  if (!ov) return;
  renderTourStep();
  ov.classList.add('open');
  ov.setAttribute('aria-hidden', 'false');
}

function closeGuidedTour(markDone = true) {
  const ov = document.getElementById('tourOverlay');
  if (ov) {
    ov.classList.remove('open');
    ov.setAttribute('aria-hidden', 'true');
  }
  if (markDone) {
    try { localStorage.setItem(TOUR_STORAGE_KEY, '1'); } catch {}
  }
}

document.getElementById('tourSkipBtn')?.addEventListener('click', () => closeGuidedTour(true));
document.getElementById('tourBackBtn')?.addEventListener('click', () => {
  if (activeTourIdx > 0) { activeTourIdx -= 1; renderTourStep(); }
});
document.getElementById('tourNextBtn')?.addEventListener('click', () => {
  if (activeTourIdx < TOUR_STEPS.length - 1) {
    activeTourIdx += 1;
    renderTourStep();
  } else {
    closeGuidedTour(true);
    toast(state.lang === 'id' ? 'Siap! Selamat mencoba showd.' : 'You\'re all set — welcome to showd.');
  }
});

function getSeenTips() {
  try { return JSON.parse(localStorage.getItem(TIPS_STORAGE_KEY) || '{}') || {}; } catch { return {}; }
}

function renderSectionTip(tab) {
  const view = document.getElementById(`view-${tab}`);
  const cfg = SECTION_TIPS[tab];
  if (!view || !cfg) return;
  const old = view.querySelector('.coach-tip-card');
  if (old) old.remove();
  const seen = getSeenTips();
  if (seen[tab]) return;
  const card = document.createElement('div');
  card.className = 'coach-tip-card';
  card.innerHTML = `<span class="coach-tip-text">${esc(state.lang === 'id' ? cfg.id : cfg.en)}</span><div class="coach-tip-actions"><button class="coach-tip-btn ghost" data-open-tour="${cfg.step}" type="button">${state.lang === 'id' ? 'Panduan' : 'Guide'}</button><button class="coach-tip-btn" type="button">${state.lang === 'id' ? 'OK' : 'Got it'}</button></div>`;
  card.querySelector('[data-open-tour]')?.addEventListener('click', () => startGuidedTour(cfg.step));
  card.querySelector('.coach-tip-btn:not(.ghost)')?.addEventListener('click', () => {
    const next = getSeenTips();
    next[tab] = true;
    try { localStorage.setItem(TIPS_STORAGE_KEY, JSON.stringify(next)); } catch {}
    card.remove();
  });
  view.insertBefore(card, view.firstChild);
}

const TAB_ORDER = { feed: 0, groups: 1, tasks: 2, you: 3 };
function switchTab(tab) {
  const prevTab = state.activeTab;
  if (prevTab === tab) {
    renderSectionTip(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  const prevIdx = TAB_ORDER[prevTab] ?? 0;
  const nextIdx = TAB_ORDER[tab] ?? 0;
  const dirCls = nextIdx >= prevIdx ? 'dir-right' : 'dir-left';
  state.activeTab = tab;
  document.querySelectorAll('.view').forEach((v) => {
    v.classList.remove('dir-left', 'dir-right');
    const isTarget = v.id === `view-${tab}`;
    v.classList.toggle('active', isTarget);
    if (isTarget) {
      void v.offsetWidth;
      v.classList.add(dirCls);
    }
  });
  document.querySelectorAll('.tab-btn[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  renderSectionTip(tab);
  window.scrollTo({ top: 0 });
  save();
}

function renderHeader() {
  document.getElementById('streakNum').textContent = state.streak;
  document.getElementById('tasksStreakNum').textContent = state.streak;
  const fol = state.members.filter((m) => m.id !== state.userId && m.following).length;
  document.getElementById('followingCountTop').textContent = fol;
  document.getElementById('followingCount').textContent = fol;
  document.getElementById('followersCount').textContent = state.followersCount;
  document.getElementById('postsCount').textContent = state.posts.filter((p) => p.authorId === state.userId).length;
  document.getElementById('notifDot').style.display = state.notifications.length ? 'block' : 'none';
}

function getPostMs(post) {
  if (!post) return 0;
  if (typeof post.createdAtMs === 'number' && post.createdAtMs > 0) return post.createdAtMs;
  const m = String(post.id || '').match(/^p_(\d{10,})$/);
  return m ? Number(m[1]) : 0;
}

function formatPostTime(post) {
  const ms = getPostMs(post);
  if (!ms) return post?.timeLabel || post?.month || '';
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return post?.timeLabel || '';
  const timeStr = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  const now = new Date();
  const isSameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (isSameDay(d, now)) return timeStr;
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  if (isSameDay(d, yest)) return `${state.lang === 'id' ? 'Kemarin' : 'Yesterday'} · ${timeStr}`;
  const dayStr = d.toLocaleDateString(state.lang === 'id' ? 'id-ID' : 'en-GB', { day: '2-digit', month: 'short' });
  return `${dayStr} · ${timeStr}`;
}

function formatShareDateTime(post) {
  const ms = getPostMs(post) || Date.now();
  const d = new Date(ms);
  const datePart = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }).toUpperCase();
  const timePart = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${datePart} · ${timePart}`;
}

function renderFeed() {
  // Story strip: ONLY you + people you actually follow (orange = unseen, muted gray = seen!)
  const seenMap = state.seenStories || {};
  const storyPeople = state.members.filter((m) => m.id === state.userId || m.following);
  document.getElementById('storyStrip').innerHTML = storyPeople
    .map((m) => {
      const mPosts = state.posts.filter((p) => p.authorId === m.id && p.visibility !== 'private');
      const hasPost = mPosts.length > 0;
      const latestId = mPosts[0]?.id || '';
      const isSeen = hasPost && seenMap[m.id] === latestId;
      const ringCls = hasPost ? (isSeen ? 'seen' : 'active') : '';
      return `<div class="story" data-open-story="${m.id}"><div class="story-ring ${ringCls}"><div class="story-inner">${avatarWithWorkload(m)}</div></div><span class="story-name">${esc(m.name || 'You')}</span></div>`;
    })
    .join('');

  const myGroupIds = new Set(state.groups.filter((g) => g.memberIds.includes(state.userId)).map((g) => g.id));
  const list = state.posts.filter((p) => {
    const a = getMember(p.authorId);
    const isMine = p.authorId === state.userId;
    if (p.visibility === 'private' && !isMine) return false;
    if (state.feedFilter === 'explore') {
      return p.visibility !== 'private';
    }
    // Only show YOU + people you actually FOLLOW in the home feed (Instagram privacy!)
    if (!isMine && !a.following && !(state.feedFilter === 'group' && p.groupId && myGroupIds.has(p.groupId))) return false;
    if (p.visibility === 'private' && state.feedFilter !== 'all') return false;
    if (state.feedFilter === 'following') return isMine || a.following;
    if (state.feedFilter === 'group') return !p.groupId || myGroupIds.has(p.groupId);
    return true;
  });

  const isId = state.lang === 'id';
  const recItems = [
    {
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><line x1="12" y1="5" x2="12" y2="19"/></svg>',
      title: isId ? 'Foto check-in 1:1' : 'Drop a check-in',
      sub: isId ? 'Dual Cam depan & belakang' : 'Snap a 1:1 photo update',
      action: 'cam',
    },
    {
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>',
      title: isId ? 'Buat grup baru' : 'Start a group',
      sub: isId ? 'Bagi tugas dari teks atau PDF' : 'Split tasks from a brief or PDF',
      action: 'group',
    },
    {
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/></svg>',
      title: isId ? 'Cari teman' : 'Find friends',
      sub: isId ? 'Lewat @handle atau kontak' : 'By @handle or contacts',
      action: 'search',
    },
    {
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.7 2.2c-.8.4-1.2 1-1.2 1.8"/><circle cx="12" cy="16.5" r="0.6" fill="currentColor"/></svg>',
      title: isId ? 'Cara pakai showd.' : 'How showd. works',
      sub: isId ? 'Panduan singkat' : 'Short walkthrough',
      action: 'tour',
    },
  ];

  const showRecommended = state.feedFilter === 'explore' || list.length < 3;
  const recHtml = showRecommended
    ? `<section class="rec-section">
        <div class="rec-head">
          <h3>${isId ? 'Mulai' : 'Get started'}</h3>
        </div>
        <div class="rec-list">
          ${recItems
            .map(
              (c) => `<button class="rec-row" data-rec-action="${c.action}" type="button">
                <span class="rec-ico">${c.icon}</span>
                <span class="rec-copy">
                  <span class="rec-title">${esc(c.title)}</span>
                  <span class="rec-sub">${esc(c.sub)}</span>
                </span>
              </button>`
            )
            .join('')}
        </div>
      </section>`
    : '';

  document.getElementById('feedStream').innerHTML = (list.length
    ? list
        .map((p) => {
          const a = getMember(p.authorId);
          const grp = state.groups.find((g) => g.id === p.groupId);
          const moodText = t('moodLabels')[a.avatar.mood] || '';
          const isPlaying = playingPostId === p.id;
          const soundIcon = isPlaying
            ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>`
            : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
          const soundFab = p.song
            ? `<button class="sound-fab ${isPlaying ? 'playing' : ''}" data-toggle-audio="${p.id}" type="button" aria-label="Toggle song sound">${soundIcon}</button>`
            : '';
          const safeImg = safeImageSrc(p.imageData);
          const media = safeImg
            ? `<div class="entry-media is-photo" data-dbl-like="${esc(p.id)}">${soundFab}<img src="${esc(safeImg)}" alt="" /><div class="media-pill">${esc(p.taskTitle)}</div></div>`
            : `<div class="entry-media" data-dbl-like="${esc(p.id)}">${soundFab}<div class="entry-text-card"><span class="eyebrow">${esc(grp ? grp.name : 'PERSONAL')}</span><div class="entry-quote">${esc(p.caption)}</div><span class="eyebrow">${esc(p.taskTitle)}</span></div></div>`;
          const tagsHtml = (p.taggedIds || []).length
            ? `<div class="entry-tags">${p.taggedIds.map((tid) => `<span class="tag-pill">@${esc(getMember(tid).name.toLowerCase())}</span>`).join('')}</div>`
            : '';
          const songHref = p.song ? safeUrl(p.song.url) : '';
          const songHtml = p.song
            ? (songHref
                ? `<a class="song-inline" href="${esc(songHref)}" target="_blank" rel="noopener noreferrer"><svg class="sp-logo-sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#1DB954"/><path d="M17.2 10.6c-3-1.8-8-1.9-10.9-1.1-.5.1-.9-.1-1-.6-.1-.5.1-.9.6-1 3.3-1 8.8-.8 12.2 1.2.4.3.6.8.3 1.2-.2.4-.8.5-1.2.3zm-.2 2.7c-.2.4-.7.5-1 .2-2.5-1.5-6.3-2-9.2-1.1-.4.1-.9-.1-1-.5s.1-.9.5-1c3.4-1 7.6-.5 10.4 1.3.4.2.5.7.3 1.1zm-1.1 2.6c-.2.3-.6.4-.9.2-2.2-1.3-4.9-1.6-8.1-.9-.3.1-.7-.1-.8-.4-.1-.3.1-.7.4-.8 3.5-.8 6.5-.5 8.9 1 .3.2.4.6.2.9z" fill="#fff"/></svg>${esc(p.song.title)} · ${esc(p.song.artist)}</a>`
                : `<span class="song-inline"><svg class="sp-logo-sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#1DB954"/><path d="M17.2 10.6c-3-1.8-8-1.9-10.9-1.1-.5.1-.9-.1-1-.6-.1-.5.1-.9.6-1 3.3-1 8.8-.8 12.2 1.2.4.3.6.8.3 1.2-.2.4-.8.5-1.2.3zm-.2 2.7c-.2.4-.7.5-1 .2-2.5-1.5-6.3-2-9.2-1.1-.4.1-.9-.1-1-.5s.1-.9.5-1c3.4-1 7.6-.5 10.4 1.3.4.2.5.7.3 1.1zm-1.1 2.6c-.2.3-.6.4-.9.2-2.2-1.3-4.9-1.6-8.1-.9-.3.1-.7-.1-.8-.4-.1-.3.1-.7.4-.8 3.5-.8 6.5-.5 8.9 1 .3.2.4.6.2.9z" fill="#fff"/></svg>${esc(p.song.title)} · ${esc(p.song.artist)}</span>`)
            : '';
          const visMap = { public: t('visPublic'), followers: t('visFollowers'), private: t('visPrivate') };
          const visBadge = p.visibility && p.visibility !== 'public'
            ? `<span class="vis-badge">${visMap[p.visibility] || ''}</span>`
            : '';
          const repostBanner = p.reposted ? `<div class="entry-repost-bar">↻ ${t('repostedLabel')}</div>` : '';
          return `
            <article class="entry">
              ${repostBanner}
              <div class="entry-head">
                <div class="entry-author" data-open-profile="${a.id}">
                  <div class="av-sm">${avatarWithWorkload(a)}</div>
                  <div>
                    <div class="entry-name">${esc(a.name)}<span class="entry-vibe">${esc(moodText)}</span>${visBadge}</div>
                    <div class="entry-meta">${grp ? esc(grp.course) + ' · ' : ''}${esc(formatPostTime(p))}</div>
                  </div>
                </div>
                ${a.id !== state.userId ? `<button class="follow-btn ${a.following ? 'on' : ''}" data-follow="${a.id}" type="button">${a.following ? t('followingBtn') : t('follow')}</button>` : `<button class="post-more-btn" data-edit-post="${p.id}" type="button" aria-label="Edit or delete post">⋯</button>`}
              </div>
              ${media}
              ${safeImg ? `<p class="entry-caption">${esc(p.caption)}</p>` : ''}
              ${songHtml}
              ${tagsHtml}
              ${(() => { const lk = safeUrl(p.link); return lk ? `<a class="entry-link" href="${esc(lk)}" target="_blank" rel="noopener noreferrer">↗ ${esc(lk.replace(/^https?:\/\//, '').split('/')[0])}</a>` : ''; })()}
              <div class="entry-foot">
                <button class="act-btn ${p.liked ? 'liked' : ''}" data-like="${p.id}" type="button">
                  <svg viewBox="0 0 24 24" fill="${p.liked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M12 21s-7-4.5-9.2-8.7C1.1 8.8 3.2 5 7 5c2.2 0 3.7 1.1 5 2.7C13.3 6.1 14.8 5 17 5c3.8 0 5.9 3.8 4.2 7.3C19 16.5 12 21 12 21z"/></svg>
                  <span class="tabular">${p.likes || 0}</span>
                </button>
                <button class="act-btn" data-comment-post="${p.id}" type="button">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.8 7L4 20.5l1.4-4.7A8 8 0 1 1 21 12z"/></svg>
                  <span class="tabular">${(p.comments || []).length}</span>
                </button>
                <button class="act-btn ${p.reposted ? 'reposted' : ''}" data-repost="${p.id}" type="button">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
                  <span class="tabular">${p.reposts || 0}</span>
                </button>
                <button class="act-btn" data-share-post="${p.id}" type="button" aria-label="Share BeReal-style card" style="margin-left:auto">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
                </button>
              </div>
            </article>`;
        })
        .join('')
    : `<div class="feed-empty-card"><p class="meta">${t('emptyFeed')}</p><div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><button class="solid-btn" type="button" onclick="document.getElementById('openCamBtn')?.click()">${state.lang === 'id' ? 'Drop proof' : 'Drop proof'}</button><button class="ghost-btn" type="button" onclick="document.getElementById('openSearchUsersBtn')?.click()">${state.lang === 'id' ? 'Cari teman' : 'Find friends'}</button></div></div>`) + recHtml;

  document.querySelectorAll('[data-rec-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.recAction;
      if (act === 'cam') document.getElementById('openCamBtn')?.click();
      else if (act === 'group') { switchTab('groups'); document.getElementById('openNewGroupBtn')?.click(); }
      else if (act === 'search') document.getElementById('openSearchUsersBtn')?.click();
      else if (act === 'tour') startGuidedTour(0);
    });
  });
}

const ST_CLS = { todo: 'st-todo', doing: 'st-doing', stuck: 'st-stuck', done: 'st-done' };
const ST_KEY = { todo: 'stTodo', doing: 'stDoing', stuck: 'stStuck', done: 'stDone' };

function paceGroupTasks(g, force = false) {
  if (!g || !Array.isArray(g.tasks) || g.tasks.length < 2) return false;
  const gDueDay = String(g.due || '').slice(0, 10);
  if (!force) {
    // Only auto-pace when ALL tasks are stacked on the exact same final deadline day
    const dueDays = g.tasks.map((tk) => String(tk.due || '').slice(0, 10));
    const uniqueDays = new Set(dueDays.filter(Boolean));
    if (uniqueDays.size !== 1 || !gDueDay || !uniqueDays.has(gDueDay)) return false;
  }
  const todayIso = localDateIso();
  const startMs = new Date(`${todayIso}T12:00:00`).getTime();
  const rawEndMs = gDueDay ? new Date(`${gDueDay}T12:00:00`).getTime() : startMs + 7 * 86400000;
  if (!force && rawEndMs - startMs < 2 * 86400000) return false;
  const endMs = rawEndMs - startMs >= 2 * 86400000 ? rawEndMs - 86400000 : Math.max(startMs, rawEndMs);
  const spread = (idx, count, fromMs, toMs) => {
    if (count <= 1 || toMs <= fromMs) return localDateIso(new Date(toMs));
    return localDateIso(new Date(fromMs + Math.round(((toMs - fromMs) * idx) / (count - 1))));
  };
  const total = g.tasks.length;
  g.tasks.forEach((tk, i) => {
    const tDue = spread(i, total, startMs, endMs);
    const prevMs = i === 0 ? startMs : new Date(`${spread(i - 1, total, startMs, endMs)}T12:00:00`).getTime();
    const curMs = new Date(`${tDue}T12:00:00`).getTime();
    tk.due = `${tDue}T18:00`;
    if (Array.isArray(tk.subtasks) && tk.subtasks.length) {
      tk.subtasks.forEach((s, si) => {
        s.due = spread(si, tk.subtasks.length, Math.min(prevMs, curMs), curMs);
      });
    }
  });
  if (window.paktFirebase?.syncGroup) window.paktFirebase.syncGroup(g);
  return true;
}

function renderGroups() {
  const activeList = activeGroupsList();
  const archivedList = state.groups.filter((g) => g.archived);
  const archWrap = document.getElementById('archivedGroupsWrap');
  const archEl = document.getElementById('archivedGroupsList');
  if (archWrap && archEl) {
    archWrap.style.display = archivedList.length ? 'block' : 'none';
    const lbl = document.getElementById('archivedGroupsLabel');
    if (lbl) lbl.textContent = state.lang === 'id' ? `Diarsipkan (${archivedList.length})` : `Archived (${archivedList.length})`;
    archEl.innerHTML = archivedList.map((ag) => `
      <div class="archived-row">
        <div style="min-width:0;flex:1">
          <div class="t-title">${esc(ag.name)}</div>
          <div class="meta">${esc(ag.course || '')} · ${ag.tasks.filter((x) => x.status === 'done').length}/${ag.tasks.length}</div>
        </div>
        <div class="archived-row-actions">
          <button class="ghost-btn" data-restore-group="${ag.id}" type="button">${state.lang === 'id' ? 'Pulihkan' : 'Restore'}</button>
          <button class="mini-icon-del" data-del-group-id="${ag.id}" type="button" aria-label="Delete group">×</button>
        </div>
      </div>`).join('');
  }

  const g = getGroup();
  const archBtn = document.getElementById('archiveGroupDirectBtn');
  const delBtn = document.getElementById('deleteGroupDirectBtn');
  if (archBtn) {
    archBtn.style.display = g ? '' : 'none';
    archBtn.textContent = state.lang === 'id' ? 'Arsip' : 'Archive';
  }
  if (delBtn) {
    delBtn.style.display = g ? '' : 'none';
    delBtn.textContent = state.lang === 'id' ? 'Hapus' : 'Delete';
  }

  if (!g) {
    document.getElementById('groupChips').innerHTML = '';
    document.getElementById('activeGroupCourse').textContent = 'START HERE';
    document.getElementById('activeGroupName').textContent = state.lang === 'id' ? 'Belum ada grup aktif' : 'No active groups';
    document.getElementById('activeGroupDue').textContent = state.lang === 'id' ? 'Tekan + Baru untuk membuat kelompok pertamamu.' : 'Tap + New to start your first group.';
    document.getElementById('activeGroupBar').style.width = '0%';
    document.getElementById('activeGroupRoster').innerHTML = '';
    document.getElementById('activeGroupProgress').textContent = '0/0';
    document.getElementById('groupTaskRows').innerHTML = `<p class="meta" style="padding:14px 0">${state.lang === 'id' ? 'Belum ada tugas. Buat grup lalu pakai Auto-split!' : 'No tasks yet. Create a group and try Auto-split.'}</p>`;
    document.getElementById('pikoStripSvg').innerHTML = pikoSVG('idle');
    document.getElementById('pikoStateTag').textContent = '';
    document.getElementById('pikoStripMsg').textContent = state.lang === 'id' ? 'Buat grup pertamamu, lalu bagikan tugas bareng!' : 'Start a group and split your first project fairly.';
    return;
  }
  // Keep roster deduplicated in place & auto-spread stacked final-day deadlines
  g.memberIds = dedupeMemberIds(g.memberIds || []);
  paceGroupTasks(g, false);
  document.getElementById('groupChips').innerHTML = activeList
    .map((x) => `<button class="g-chip ${x.id === g.id ? 'active' : ''}" data-select-group="${x.id}" type="button">${esc(x.name)}</button>`)
    .join('');

  document.getElementById('activeGroupCourse').textContent = g.course;
  document.getElementById('activeGroupName').textContent = g.name;
  document.getElementById('activeGroupDue').textContent = `${t('duePrefix')} ${shortDate(g.due)}`;

  document.getElementById('activeGroupRoster').innerHTML = g.memberIds
    .map((id) => {
      const m = getMember(id);
      const st = memberStatusInGroup(g, id);
      const wMood = computeWorkloadMood(id);
      const moodCls = wMood === 'burnout' ? 'mood-burnout' : wMood === 'smile' ? 'mood-chill' : '';
      return `<div class="roster-item"><div class="roster-av ${moodCls}">${avatarWithWorkload(m)}</div><span class="roster-name">${esc(m.name)}</span><span class="roster-status ${st}"></span></div>`;
    })
    .join('');

  const done = g.tasks.filter((x) => x.status === 'done').length;
  const pct = g.tasks.length ? Math.round((done / g.tasks.length) * 100) : 0;
  const hasStuck = g.tasks.some((x) => x.status === 'stuck');
  document.getElementById('activeGroupProgress').textContent = `${done}/${g.tasks.length}`;
  document.getElementById('activeGroupBar').style.width = `${pct}%`;

  // Update Piko Mascot Companion Mood from REAL progress (done, overdue, stuck, due today)
  const todayIsoPiko = localDateIso();
  const overdueInG = g.tasks.filter((x) => x.status !== 'done' && x.due && String(x.due).slice(0, 10) < todayIsoPiko).length;
  const dueTodayInG = g.tasks.filter((x) => x.status !== 'done' && x.due && String(x.due).slice(0, 10) === todayIsoPiko).length;
  let pikoMood = 'idle';
  let pikoState = state.lang === 'id' ? '· aman' : '· on track';
  let pikoMsg = state.lang === 'id'
    ? `${g.tasks.length - done} tugas lagi sebelum H-1 revisi. Santai tapi konsisten!`
    : `${g.tasks.length - done} task${g.tasks.length - done === 1 ? '' : 's'} left before revision buffer. Steady pace!`;
  if (g.tasks.length > 0 && done === g.tasks.length) {
    pikoMood = 'happy';
    pikoState = state.lang === 'id' ? '· bangga' : '· proud';
    pikoMsg = state.lang === 'id' ? 'Semua beres! Revisi aman, tim kalian keren!' : 'All wrapped! Team kept the promise.';
  } else if (overdueInG > 0) {
    pikoMood = 'worried';
    pikoState = state.lang === 'id' ? `· ${overdueInG} telat` : `· ${overdueInG} overdue`;
    pikoMsg = state.lang === 'id'
      ? `${overdueInG} tugas lewat jadwal. Buka tab Today untuk Auto-reschedule!`
      : `${overdueInG} task${overdueInG > 1 ? 's' : ''} slipped past due. Tap Reschedule in Today!`;
  } else if (hasStuck) {
    pikoMood = 'worried';
    pikoState = state.lang === 'id' ? '· butuh bantu' : '· needs a hand';
    pikoMsg = state.lang === 'id' ? 'Ada yang lagi macet. Cek & bantu yuk!' : 'Someone is stuck. Jump in and unblock them.';
  } else if (dueTodayInG > 0) {
    pikoMood = 'idle';
    pikoState = state.lang === 'id' ? `· ${dueTodayInG} hari ini` : `· ${dueTodayInG} due today`;
    pikoMsg = state.lang === 'id'
      ? `${dueTodayInG} target jatuh tempo hari ini — yuk fokus 25 menit!`
      : `${dueTodayInG} milestone${dueTodayInG > 1 ? 's' : ''} due today — lock in for 25 min!`;
  }
  document.getElementById('pikoStripSvg').innerHTML = pikoSVG(pikoMood);
  document.getElementById('pikoStateTag').textContent = pikoState;
  document.getElementById('pikoStripMsg').textContent = pikoMsg;

  document.querySelectorAll('[data-gt-filter]').forEach((b) => {
    b.classList.toggle('active', b.dataset.gtFilter === activeGroupTaskFilter);
  });

  const visibleTasks = g.tasks.filter((tk) => {
    if (activeGroupTaskFilter === 'mine') return tk.ownerId === state.userId;
    if (activeGroupTaskFilter === 'open') return !tk.ownerId;
    if (activeGroupTaskFilter === 'stuck') return tk.status === 'stuck';
    if (activeGroupTaskFilter === 'done') return tk.status === 'done';
    return true;
  });

  document.getElementById('groupTaskRows').innerHTML = visibleTasks.length
    ? visibleTasks
    .map((task) => {
      const owner = task.ownerId ? getMember(task.ownerId).name : t('unassigned');
      const subs = task.subtasks || [];
      const subDone = subs.filter((s) => s.done).length;
      const isExp = expandedTaskIds.has(task.id);
      const subHtml = isExp
        ? `<div class="subtask-box">
             ${subs.map((s) => `<div class="subtask-item ${s.done ? 'done' : ''}"><div class="subtask-main" data-toggle-sub="${esc(task.id)}::${esc(s.id)}"><span class="subtask-check">${s.done ? '✓' : ''}</span><span>${esc(s.title)}</span></div>${s.due ? `<span class="subtask-due">${shortDate(`${s.due}T18:00`)}</span>` : ''}<button class="subtask-del-btn" data-del-sub="${esc(task.id)}::${esc(s.id)}" type="button" aria-label="Delete step">×</button></div>`).join('')}
             <form class="subtask-add-row" data-add-sub-form="${esc(task.id)}">
               <input type="text" placeholder="${state.lang === 'id' ? '+ Tambah sub-bab...' : '+ Add sub-step...'}" required />
               <button type="submit">+</button>
             </form>
           </div>`
        : '';
      return `
        <div class="t-row" style="flex-direction:column;align-items:stretch">
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
            <div style="flex:1;min-width:0">
              <div class="t-title ${task.status === 'done' ? 'done' : ''}">${esc(task.title)} ${task.pts ? `<span class="weight-pill ${task.pts >= 3 ? 'w-heavy' : task.pts === 2 ? 'w-med' : 'w-light'}" style="margin-left:4px">${task.pts}p</span>` : ''}</div>
              ${task.note ? `<div class="plan-desc" style="margin-top:2px">${esc(task.note)}</div>` : ''}
              <div class="t-meta">
                <span>${esc(owner)}</span>
                ${task.due ? `<span>· ${shortDate(task.due)}</span>` : ''}
                <button class="subtask-toggle" data-expand-task="${esc(task.id)}" type="button">${subs.length ? `${subDone}/${subs.length} ` : ''}${state.lang === 'id' ? 'Roadmap' : 'Steps'} ${isExp ? '▴' : '▾'}</button>
                <a class="cal-link" href="${gcalUrl(`${g.name}: ${task.title}`, task.due)}" target="_blank" rel="noopener noreferrer">${t('gcal')}</a>
                <button class="cal-link" data-ics-gtask="${esc(task.id)}" type="button">.ics</button>
                ${task.ownerId && task.ownerId !== state.userId && task.status !== 'done' ? `<button class="cal-link" style="color:var(--accent);font-weight:700" data-nudge-gtask="${esc(task.id)}" type="button">${t('nudgeBtn')}</button>` : ''}
              </div>
            </div>
            <div class="t-right">
              <button class="st-pill ${ST_CLS[task.status]}" data-cycle-gtask="${esc(task.id)}" type="button">${t(ST_KEY[task.status])}</button>
              <button class="mini-icon-del" data-del-gtask="${esc(task.id)}" type="button" aria-label="Delete task">×</button>
            </div>
          </div>
          ${subHtml}
        </div>`;
    })
    .join('')
    : `<p class="meta" style="padding:14px 0">No tasks in this view.</p>`;
}

function renderTasks() {
  const days = state.lang === 'id' ? ['S', 'S', 'R', 'K', 'J', 'S', 'M'] : ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const sCount = Number(state.streak || 0);
  const lit = days.map((_, i) => {
    const daysAgo = 6 - i;
    if (daysAgo === 0) return Boolean(state.postedToday);
    return sCount > (state.postedToday ? daysAgo : daysAgo - 1) && sCount > 0;
  });
  document.getElementById('weekStrip').innerHTML = days
    .map((d, i) => `<div class="w-cell ${lit[i] ? 'lit' : ''}">${d}<span class="w-dot"></span></div>`)
    .join('');

  const done = state.personalTasks.filter((x) => x.done).length;
  document.getElementById('personalRatio').textContent = `${done}/${state.personalTasks.length}`;

  const todayIsoDash = localDateIso();
  const myGroupTasks = [];
  activeGroupsList().forEach((grp) => {
    paceGroupTasks(grp, false);
    (grp.tasks || []).forEach((tk) => {
      if (isMyTaskOwner(tk.ownerId)) myGroupTasks.push({ group: grp, task: tk });
    });
  });
  // Sort: overdue first -> due today -> upcoming chronologically -> done last
  myGroupTasks.sort((a, b) => {
    if ((a.task.status === 'done') !== (b.task.status === 'done')) return a.task.status === 'done' ? 1 : -1;
    const da = String(a.task.due || '9999-12-31').slice(0, 10);
    const db = String(b.task.due || '9999-12-31').slice(0, 10);
    return da.localeCompare(db);
  });
  const myGroupDone = myGroupTasks.filter((x) => x.task.status === 'done').length;
  const myOpenGroupTasks = myGroupTasks.length - myGroupDone;
  const overdueTasks = myGroupTasks.filter((x) => x.task.status !== 'done' && x.task.due && String(x.task.due).slice(0, 10) < todayIsoDash);
  const overdueBanner = document.getElementById('overdueBanner');
  if (overdueBanner) {
    overdueBanner.style.display = overdueTasks.length ? 'flex' : 'none';
    const ot = document.getElementById('overdueTitle');
    const os = document.getElementById('overdueSub');
    const ob = document.getElementById('autoRescheduleBtn');
    if (ot) ot.textContent = state.lang === 'id' ? `${overdueTasks.length} tugas lewat target harian` : `${overdueTasks.length} overdue task${overdueTasks.length > 1 ? 's' : ''}`;
    if (os) os.textContent = state.lang === 'id' ? 'Bagi ulang otomatis ke hari tersisa sebelum H-1.' : 'Redistribute smoothly before the final revision buffer.';
    if (ob) ob.textContent = state.lang === 'id' ? 'Jadwal ulang' : 'Reschedule';
  }

  const gtLbl = document.getElementById('myGroupTasksLabel');
  if (gtLbl) gtLbl.textContent = state.lang === 'id' ? 'Jadwal & tugas grup kamu' : 'Today & upcoming group tasks';
  const gtRatio = document.getElementById('myGroupTasksRatio');
  if (gtRatio) gtRatio.textContent = `${myGroupDone}/${myGroupTasks.length}`;

  const gtRows = document.getElementById('myGroupTaskRows');
  if (gtRows) {
    gtRows.innerHTML = myGroupTasks.length
      ? myGroupTasks.map(({ group, task }) => {
          const tdStr = String(task.due || '').slice(0, 10);
          const isOver = task.status !== 'done' && tdStr && tdStr < todayIsoDash;
          const isToday = task.status !== 'done' && tdStr && tdStr === todayIsoDash;
          const statusChip = isOver
            ? `<span class="due-chip is-overdue">${state.lang === 'id' ? 'Telat' : 'Overdue'}</span>`
            : isToday
              ? `<span class="due-chip is-today">${state.lang === 'id' ? 'Hari ini' : 'Today'}</span>`
              : '';
          return `
          <div class="t-row">
            <div style="flex:1;min-width:0">
              <div class="t-title ${task.status === 'done' ? 'done' : ''}">${esc(task.title)} ${task.pts ? `<span class="weight-pill ${task.pts >= 3 ? 'w-heavy' : task.pts === 2 ? 'w-med' : 'w-light'}" style="margin-left:4px">${task.pts}p</span>` : ''} ${statusChip}</div>
              <div class="t-meta">
                <button class="group-badge-pill" data-jump-group="${group.id}" type="button">${esc(group.name)}</button>
                ${task.due ? `<span>· ${shortDate(task.due)}</span>` : ''}
                <a class="cal-link" href="${gcalUrl(`${group.name}: ${task.title}`, task.due)}" target="_blank" rel="noopener noreferrer">${t('gcal')}</a>
              </div>
            </div>
            <div class="t-right">
              <button class="st-pill ${ST_CLS[task.status]}" data-cycle-my-gtask="${group.id}::${task.id}" type="button">${t(ST_KEY[task.status])}</button>
              <button class="mini-icon-del" data-del-my-gtask="${group.id}::${task.id}" type="button" aria-label="Delete task">×</button>
            </div>
          </div>`;
        }).join('')
      : `<p class="meta" style="padding:10px 0">${state.lang === 'id' ? 'Belum ada tugas grup yang kebagian ke kamu.' : 'No group tasks assigned to you yet.'}</p>`;
  }

  // Update Google Calendar auto-sync row
  const gcalConnected = Boolean(window.paktFirebase?.getGcalToken?.());
  const gcMeta = document.getElementById('gcalStatusMeta');
  const gcBtn = document.getElementById('connectGcalBtn');
  const gcSync = document.getElementById('gcalSyncAllBtn');
  const expBtn = document.getElementById('exportAllIcsBtn');
  if (expBtn) expBtn.textContent = state.lang === 'id' ? 'Export .ics' : 'Export .ics';
  if (gcMeta) {
    gcMeta.textContent = gcalConnected
      ? (state.lang === 'id' ? 'Google Calendar terhubung — otomatis sinkron' : 'Google Calendar connected — auto-sync on')
      : (state.lang === 'id' ? 'Import semua deadline ke kalender sekali tap.' : 'Import all deadlines to your calendar in one tap.');
  }
  if (gcBtn) {
    gcBtn.textContent = gcalConnected
      ? (state.lang === 'id' ? 'Putus Google' : 'Disconnect Google')
      : (state.lang === 'id' ? 'Google Sync' : 'Google Sync');
    gcBtn.className = 'ghost-btn';
  }
  if (gcSync) {
    gcSync.style.display = gcalConnected ? '' : 'none';
    gcSync.textContent = state.lang === 'id' ? 'Sinkron semua' : 'Sync all';
  }

  const fBox = document.getElementById('focusSummaryBox');
  if (fBox) {
    fBox.innerHTML = `<div><strong>${t('crossGroupLabel')}</strong><div class="meta">${myOpenGroupTasks} ${t('openTasksSuffix')}</div></div><span class="focus-summary-num">${myOpenGroupTasks}</span>`;
  }

  // Update 3-stat dashboard summary
  const totalOpenAll = myOpenGroupTasks + (state.personalTasks.length - done);
  const totalAll = myGroupTasks.length + state.personalTasks.length;
  const totalDoneAll = myGroupDone + done;
  const donePct = totalAll ? Math.round((totalDoneAll / totalAll) * 100) : 0;
  const dOpen = document.getElementById('dashOpenNum');
  const dDone = document.getElementById('dashDoneNum');
  const dGrp = document.getElementById('dashGroupsNum');
  const dBar = document.getElementById('dashProgressBar');
  const lOpen = document.getElementById('dashOpenLabel');
  const lDone = document.getElementById('dashDoneLabel');
  const lGrp = document.getElementById('dashGroupsLabel');
  if (dOpen) dOpen.textContent = String(totalOpenAll);
  if (dDone) dDone.textContent = `${donePct}%`;
  if (dGrp) dGrp.textContent = String(activeGroupsList().length);
  if (dBar) dBar.style.width = `${donePct}%`;
  if (lOpen) lOpen.textContent = state.lang === 'id' ? 'Aktif' : 'Open';
  if (lDone) lDone.textContent = state.lang === 'id' ? 'Selesai' : 'Done';
  if (lGrp) lGrp.textContent = state.lang === 'id' ? 'Grup' : 'Groups';

  document.getElementById('personalTaskRows').innerHTML = state.personalTasks
    .map(
      (task) => `
      <div class="t-row">
        <div>
          <div class="t-title ${task.done ? 'done' : ''}">${esc(task.title)}</div>
          <div class="t-meta">
            ${task.due ? `<span>${shortDate(task.due)}</span>` : ''}
            <a class="cal-link" href="${gcalUrl(task.title, task.due)}" target="_blank" rel="noopener noreferrer">${t('gcal')}</a>
            <button class="cal-link" data-ics-ptask="${task.id}" type="button">.ics</button>
          </div>
        </div>
        <div class="t-right">
          <button class="st-pill ${task.done ? 'st-done' : 'st-doing'}" data-proof-ptask="${task.id}" type="button">
            ${task.done ? t('stDone') : t('proofBtn')}
          </button>
          <button class="mini-icon-del" data-del-ptask="${task.id}" type="button" aria-label="Delete task">×</button>
        </div>
      </div>`
    )
    .join('');

  document.getElementById('reminderTimeInput').value = state.reminderTime;
  updateNotifMeta();
}

function updateNotifMeta() {
  const el = document.getElementById('notifStatusMeta');
  if (!('Notification' in window)) { el.textContent = t('notifDenied'); return; }
  if (Notification.permission === 'granted') el.textContent = `${t('notifGranted')} ${state.reminderTime}`;
  else if (Notification.permission === 'denied') el.textContent = t('notifDenied');
  else el.textContent = t('notifDefault');
}

function renderYou() {
  const me = getMe();
  document.getElementById('profileHandleTop').textContent = me.handle;
  document.getElementById('profileAvatarBig').innerHTML = avatarWithWorkload(me);
  document.getElementById('profileName').textContent = me.name;
  document.getElementById('profileBio').textContent = state.bio || '';

  // Privacy & Spotify status in Settings
  document.querySelectorAll('[data-set-privacy]').forEach((b) => {
    b.classList.toggle('active', b.dataset.setPrivacy === (state.defaultPrivacy || 'public'));
  });
  const gcConnected = Boolean(window.paktFirebase?.getGcalToken?.());
  const sGcMeta = document.getElementById('settingsGcalMeta');
  const sGcSync = document.getElementById('settingsGcalSyncBtn');
  if (sGcMeta) sGcMeta.textContent = gcConnected ? (state.lang === 'id' ? 'Terhubung ›' : 'Connected ›') : (state.lang === 'id' ? 'Sambungkan ›' : 'Connect ›');
  if (sGcSync) sGcSync.style.display = gcConnected ? '' : 'none';
  const pGcMeta = document.getElementById('permGcalMeta');
  if (pGcMeta) pGcMeta.textContent = gcConnected ? (state.lang === 'id' ? 'Terhubung ✓' : 'Connected ✓') : (state.lang === 'id' ? 'Sambungkan ›' : 'Connect ›');
  if (window.showdSpotify?.updateStatusUI) window.showdSpotify.updateStatusUI();

  // Profile Tabs (Updates / Reposts / Private)
  document.querySelectorAll('[data-profile-tab]').forEach((b) => {
    b.classList.toggle('active', b.dataset.profileTab === state.activeProfileTab);
  });

  // Recent Months archive strip
  const baseList = state.activeProfileTab === 'reposts'
    ? state.posts.filter((p) => p.reposted)
    : state.activeProfileTab === 'private'
      ? state.posts.filter((p) => p.authorId === state.userId && p.visibility === 'private')
      : state.posts.filter((p) => p.authorId === state.userId && p.visibility !== 'private');

  const months = [...new Set(baseList.map((p) => p.month || 'Dec 2026'))];
  const mStrip = document.getElementById('profileMonthStrip');
  if (mStrip) {
    mStrip.innerHTML = [`<button class="month-chip ${state.selectedProfileMonth === 'all' ? 'active' : ''}" data-profile-month="all" type="button">${t('allMonths')}</button>`]
      .concat(months.map((m) => `<button class="month-chip ${state.selectedProfileMonth === m ? 'active' : ''}" data-profile-month="${esc(m)}" type="button">${esc(m)}</button>`))
      .join('');
  }

  const items = state.selectedProfileMonth === 'all'
    ? baseList
    : baseList.filter((p) => (p.month || 'Dec 2026') === state.selectedProfileMonth);

  const grid = document.getElementById('profilePostsGrid');
  const emptyText = state.activeProfileTab === 'reposts'
    ? t('emptyReposts')
    : state.activeProfileTab === 'private'
      ? t('emptyPrivate')
      : t('emptyProfilePosts');
  grid.innerHTML = items.length
    ? items
        .map((p) => {
          const si = safeImageSrc(p.imageData);
          return si
            ? `<div class="pgrid-card" data-open-post-detail="${esc(p.id)}"><img src="${esc(si)}" alt="" /></div>`
            : `<div class="pgrid-card" data-open-post-detail="${esc(p.id)}"><span class="eyebrow">${esc(p.month || p.timeLabel)}</span><div class="pgrid-card-quote">${esc(p.caption)}</div><span class="meta">${p.song ? '♪ ' + esc(p.song.title) : esc(p.taskTitle)}</span></div>`;
        })
        .join('')
    : `<p class="meta" style="grid-column:1/-1;text-align:center;padding:24px 0">${emptyText}</p>`;

  // Sync Character Editor Sheet (Smart template + trait toggles)
  const charImg = document.getElementById('charAvatarImg');
  if (charImg) charImg.src = avatarImgUrl(me);
  document.getElementById('toggleGlassesBtn')?.classList.toggle('active', !!me.avatar.glasses);
  document.getElementById('useCleanPhotoBtn').style.display = me.avatar.rawPhoto ? 'inline-flex' : 'none';
  document.getElementById('useCleanPhotoBtn')?.classList.toggle('active', !!me.avatar.useRealPhoto);
  const mNote = document.getElementById('selfieMatchNote');
  if (mNote) {
    mNote.style.display = me.avatar.rawPhoto ? 'block' : 'none';
    mNote.textContent = t('matchedSelfieMsg');
  }
  document.getElementById('charNameInput').value = me.name;
  document.getElementById('charBioInput').value = state.bio || '';
  document.getElementById('styleOpts').innerHTML = AVATAR_STYLES
    .map((s) => `<button class="opt ${(me.avatar.style || 'adventurer') === s.id ? 'active' : ''}" data-av-style="${s.id}" type="button">${s.label}</button>`)
    .join('');
  document.getElementById('bgSwatches').innerHTML = BACKDROPS
    .map((c) => `<button class="sw ${me.avatar.bg === c ? 'active' : ''}" style="background:${c}" data-av="bg" data-val="${c}" type="button"></button>`)
    .join('');
}

let activeDetailPostId = null;
let pdCarouselIds = [];

function renderPostDetailBody(post) {
  if (!post) return;
  activeDetailPostId = post.id;
  const myUid = window.paktFirebase?.auth?.currentUser?.uid;
  const isMine = post.authorId === state.userId || (myUid && post.authorId === myUid);

  if (!isMine && window.paktFirebase?.markPostViewed) {
    window.paktFirebase.markPostViewed(post.id);
    if (!Array.isArray(post.viewedBy)) post.viewedBy = [];
    if (myUid && !post.viewedBy.includes(myUid)) post.viewedBy.push(myUid);
  }

  const author = isMine ? getMe() : getMember(post.authorId);
  const bgEl = document.getElementById('pdAmbientBg');
  if (bgEl) {
    const safeBg = safeImageSrc(post.imageData);
    bgEl.style.backgroundImage = safeBg ? `url("${safeBg}")` : 'none';
  }
  const avEl = document.getElementById('pdAuthorAvatar');
  if (avEl) avEl.innerHTML = avatarWithWorkload(author);
  const nmEl = document.getElementById('pdAuthorName');
  if (nmEl) nmEl.textContent = author.handle || author.name || 'You';
  const tmEl = document.getElementById('pdAuthorTime');
  if (tmEl) tmEl.textContent = formatPostTime(post);

  const moreBtn = document.getElementById('pdMoreBtn');
  if (moreBtn) moreBtn.style.display = isMine ? '' : 'none';

  const capEl = document.getElementById('pdCaption');
  if (capEl) {
    capEl.textContent = post.caption || (isMine ? (state.lang === 'id' ? 'Tambah caption...' : 'Add a caption...') : '');
    capEl.style.opacity = post.caption ? '1' : '0.5';
  }

  const pillsEl = document.getElementById('pdPillsRow');
  if (pillsEl) {
    const pills = [];
    if (post.song?.title) {
      const artSrc = post.song.artwork || post.song.art || '';
      const art = artSrc ? `<img src="${esc(artSrc)}" alt="" style="width:16px;height:16px;border-radius:4px;object-fit:cover" />` : '';
      pills.push(`<span class="pd-dark-pill">${art}${esc(post.song.artist ? `${post.song.artist} - ${post.song.title}` : post.song.title)} <span style="width:10px;height:10px;border-radius:50%;background:#1DB954;display:inline-block"></span></span>`);
    }
    if (post.taskTitle) {
      pills.push(`<span class="pd-dark-pill">▸ ${esc(post.taskTitle)}</span>`);
    }
    pillsEl.innerHTML = pills.join('');
  }

  const viewers = Array.isArray(post.viewedBy) ? Array.from(new Set(post.viewedBy)) : [];
  const comments = Array.isArray(post.comments) ? post.comments : [];

  const vLbl = document.getElementById('pdViewersLabel');
  const vCnt = document.getElementById('pdViewersCount');
  const mini = document.getElementById('pdMiniStats');
  if (vLbl) vLbl.textContent = state.lang === 'id' ? 'Penonton' : 'Viewers';
  if (vCnt) vCnt.textContent = String(viewers.length);
  if (mini) mini.textContent = `${post.likes || 0} ${state.lang === 'id' ? 'suka' : 'likes'} · ${post.reposts || 0} repost`;

  const vList = document.getElementById('pdViewersList');
  if (vList) {
    vList.innerHTML = viewers.length
      ? viewers.map((vid) => {
          const vm = getMember(vid);
          return `<div class="pd-viewer-row" data-open-profile="${esc(vid)}">
            <div class="av-sm">${avatarWithWorkload(vm)}</div>
            <div style="min-width:0;flex:1">
              <div class="entry-name">${esc(vm.name)}</div>
              <div class="meta">${esc(vm.handle || '')}</div>
            </div>
            <span class="meta">›</span>
          </div>`;
        }).join('')
      : `<div class="pd-empty-note">${state.lang === 'id' ? 'Belum ada penonton.' : 'No viewers yet.'}</div>`;
  }

  const cLbl = document.getElementById('pdCommentsLabel');
  const cCnt = document.getElementById('pdCommentsCount');
  if (cLbl) cLbl.textContent = state.lang === 'id' ? 'Komentar' : 'Comments';
  if (cCnt) cCnt.textContent = String(comments.length);

  const cList = document.getElementById('pdCommentsList');
  if (cList) {
    cList.innerHTML = comments.length
      ? comments.map((c) => {
          const isMyC = c.authorUid && myUid ? c.authorUid === myUid : c.authorId === state.userId;
          const ca = isMyC
            ? getMe()
            : (state.members.find((m) => m.id === c.authorUid) || { name: c.authorName || 'Friend', handle: c.authorName ? `@${String(c.authorName).toLowerCase().replace(/[^a-z0-9]/g, '')}` : '@friend', avatar: { style: 'adventurer', seed: c.authorName || 'pakt', bg: '#EFECE4' } });
          const replyHandle = ca.handle || `@${String(ca.name || 'friend').toLowerCase().replace(/[^a-z0-9]/g, '')}`;
          return `<div class="comment-row">
            <div class="av-sm">${avatarWithWorkload(ca)}</div>
            <div style="flex:1;min-width:0">
              <div class="entry-name">${esc(ca.name)} <span class="entry-meta">· ${esc(c.time)}</span></div>
              <div class="comment-text">${esc(c.text)}</div>
              <button class="comment-reply-btn" data-reply-handle="${esc(replyHandle)}" type="button">${state.lang === 'id' ? 'Balas' : 'Reply'}</button>
            </div>
          </div>`;
        }).join('')
      : `<div class="pd-empty-note">${t('noComments')}</div>`;
  }

  const cIn = document.getElementById('pdCommentInput');
  if (cIn) cIn.placeholder = state.lang === 'id' ? 'Tambah komentar...' : 'Add a comment...';
}

function openPostDetail(postId) {
  const post = state.posts.find((p) => p.id === postId);
  if (!post) return;
  const authorId = post.authorId;
  const pool = state.posts.filter((p) => p.authorId === authorId && (p.visibility !== 'private' || authorId === state.userId));
  const list = pool.length ? pool : [post];
  pdCarouselIds = list.map((p) => p.id);

  const carousel = document.getElementById('pdCarousel');
  if (carousel) {
    carousel.innerHTML = list.map((p) => {
      const si = safeImageSrc(p.imageData);
      return `<div class="pd-slide ${p.id === postId ? 'active' : ''}" data-pd-slide="${esc(p.id)}">
        ${si ? `<img src="${esc(si)}" alt="" />` : `<div class="pd-slide-quote">${esc(p.caption || p.taskTitle || '')}</div>`}
      </div>`;
    }).join('');
  }

  renderPostDetailBody(post);
  const viewer = document.querySelector('#postDetailSheet .pd-viewer');
  const scrollArea = document.querySelector('#postDetailSheet .pd-scroll-area');
  if (viewer) viewer.classList.remove('is-scrolled');
  if (scrollArea) scrollArea.scrollTop = 0;
  if (carousel) {
    carousel.style.transform = 'translate3d(0, 0, 0) scale(1)';
    carousel.style.opacity = '1';
  }
  const sheet = document.getElementById('postDetailSheet');
  if (sheet) sheet.classList.add('open');

  requestAnimationFrame(() => {
    const targetSlide = carousel?.querySelector(`[data-pd-slide="${postId}"]`);
    if (targetSlide) targetSlide.scrollIntoView({ inline: 'center', block: 'nearest' });
  });
}

let pdProgrammaticScroll = false;
document.getElementById('pdCarousel')?.addEventListener('click', (e) => {
  const sl = e.target.closest('[data-pd-slide]');
  if (!sl) return;
  const pid = sl.dataset.pdSlide;
  const post = state.posts.find((p) => p.id === pid);
  if (!post) return;
  pdProgrammaticScroll = true;
  document.querySelectorAll('#pdCarousel .pd-slide').forEach((el) => el.classList.toggle('active', el.dataset.pdSlide === pid));
  sl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  renderPostDetailBody(post);
  setTimeout(() => { pdProgrammaticScroll = false; }, 380);
});

let pdScrollTimer = null;
document.getElementById('pdCarousel')?.addEventListener('scroll', () => {
  if (pdProgrammaticScroll) return;
  clearTimeout(pdScrollTimer);
  pdScrollTimer = setTimeout(() => {
    const carousel = document.getElementById('pdCarousel');
    if (!carousel) return;
    const center = carousel.scrollLeft + carousel.clientWidth / 2;
    let best = null;
    let bestDist = Infinity;
    carousel.querySelectorAll('.pd-slide').forEach((el) => {
      const mid = el.offsetLeft + el.clientWidth / 2;
      const dist = Math.abs(mid - center);
      if (dist < bestDist) { bestDist = dist; best = el; }
    });
    if (best && best.dataset.pdSlide !== activeDetailPostId) {
      const pid = best.dataset.pdSlide;
      const post = state.posts.find((p) => p.id === pid);
      if (post) {
        carousel.querySelectorAll('.pd-slide').forEach((el) => el.classList.toggle('active', el === best));
        renderPostDetailBody(post);
      }
    }
  }, 100);
}, { passive: true });

document.getElementById('pdSharePostBtn')?.addEventListener('click', () => {
  const post = state.posts.find((p) => p.id === activeDetailPostId);
  if (post && typeof sharePostAsBeRealCard === 'function') sharePostAsBeRealCard(post);
});

// Pure GPU transform shrink-on-scroll (ZERO layout shift / ZERO scroll oscillation!)
let pdRafId = 0;
document.querySelector('#postDetailSheet .pd-scroll-area')?.addEventListener('scroll', (e) => {
  const sc = e.currentTarget.scrollTop || 0;
  cancelAnimationFrame(pdRafId);
  pdRafId = requestAnimationFrame(() => {
    const carousel = document.getElementById('pdCarousel');
    if (!carousel) return;
    const progress = Math.min(1, Math.max(0, sc / 220));
    const scale = 1 - progress * 0.24;
    const ty = progress * 36;
    carousel.style.transform = `translate3d(0, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
    carousel.style.opacity = (1 - progress * 0.15).toFixed(3);
  });
}, { passive: true });

document.getElementById('pdMoreBtn')?.addEventListener('click', () => {
  if (!activeDetailPostId) return;
  const post = state.posts.find((x) => x.id === activeDetailPostId);
  if (!post) return;
  editingPostId = post.id;
  editingPostPrivacy = post.visibility || 'public';
  const capEl = document.getElementById('editPostCaption');
  const linkEl = document.getElementById('editPostLink');
  if (capEl) capEl.value = post.caption || '';
  if (linkEl) linkEl.value = post.link || '';
  document.querySelectorAll('[data-edit-privacy]').forEach((b) => {
    b.classList.toggle('active', b.dataset.editPrivacy === editingPostPrivacy);
  });
  document.getElementById('editPostSheet')?.classList.add('open');
});

document.getElementById('pdCommentForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!activeDetailPostId) return;
  const inp = document.getElementById('pdCommentInput');
  const text = inp.value.trim();
  if (!text) return;
  const post = state.posts.find((p) => p.id === activeDetailPostId);
  if (!post) return;
  const me = getMe();
  const cObj = {
    authorId: state.userId,
    authorUid: window.paktFirebase?.auth?.currentUser?.uid || state.userId,
    authorName: me.name || 'Friend',
    text,
    time: state.lang === 'id' ? 'Baru' : 'Now',
  };
  if (!Array.isArray(post.comments)) post.comments = [];
  post.comments.push(cObj);
  if (window.paktFirebase?.addSharedComment) {
    window.paktFirebase.addSharedComment(post.id, cObj, post.authorId);
  }
  inp.value = '';
  save();
  renderPostDetailBody(post);
  renderFeed();
});

function renderCommentsSheet(postId) {
  activeCommentPostId = postId;
  const post = state.posts.find((p) => p.id === postId);
  if (!post) return;
  const comments = post.comments || [];
  document.getElementById('commentsList').innerHTML = comments.length
    ? comments
        .map((c) => {
          const myUid = window.paktFirebase?.auth?.currentUser?.uid;
          const isMine = c.authorUid && myUid ? c.authorUid === myUid : c.authorId === state.userId;
          const author = isMine
            ? getMe()
            : (state.members.find((m) => m.id === c.authorUid) || { name: c.authorName || 'Friend', avatar: { style: 'adventurer', seed: c.authorName || 'pakt', bg: '#EFECE4' } });
          const openAttr = isMine ? '' : (c.authorUid ? `data-open-profile="${esc(c.authorUid)}" style="cursor:pointer"` : '');
          return `<div class="comment-row"><div class="av-sm" ${openAttr}>${avatarWithWorkload(author)}</div><div><div class="entry-name" ${openAttr}>${esc(author.name)} <span class="entry-meta">· ${esc(c.time)}</span></div><div class="comment-text">${esc(c.text)}</div></div></div>`;
        })
        .join('')
    : `<p class="meta" style="padding:8px 0">${t('noComments')}</p>`;
  document.getElementById('commentsSheet').classList.add('open');
}

function drawWheel() {
  const g = getGroup();
  const canvas = document.getElementById('spinCanvas');
  const ctx = canvas.getContext('2d');
  const cx = canvas.width / 2;
  const r = cx - 4;
  const n = g.memberIds.length;
  const arc = (2 * Math.PI) / n;
  const shades = ['#F4F3EF', '#E7E5DE', '#DCDBD3', '#EFECE6', '#E1DFD7'];
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  g.memberIds.forEach((id, i) => {
    const m = getMember(id);
    const s = i * arc - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(cx, cx);
    ctx.arc(cx, cx, r, s, s + arc);
    ctx.closePath();
    ctx.fillStyle = shades[i % shades.length];
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.save();
    ctx.translate(cx, cx);
    ctx.rotate(s + arc / 2);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#141413';
    ctx.font = '600 13px Inter, sans-serif';
    ctx.fillText(m.name, r - 16, 4);
    ctx.restore();
  });
}

function openSpinSheet() {
  const g = getGroup();
  if (!g) return toast(state.lang === 'id' ? 'Buat grup dulu ya!' : 'Create a group first');
  renderFairSummary(g);
  const open = g.tasks.filter((x) => !x.ownerId);
  const src = open.length ? open : g.tasks;
  document.getElementById('spinTaskSelect').innerHTML = src.map((x) => `<option value="${x.id}">${esc(x.title)}</option>`).join('');
  document.getElementById('spinResult').textContent = '';
  drawWheel();
  document.getElementById('spinSheet').classList.add('open');
}

function stopCam() {
  if (camStream) { camStream.getTracks().forEach((tr) => tr.stop()); camStream = null; }
  const v = document.getElementById('camVideo');
  v.srcObject = null; v.hidden = true;
  document.getElementById('shutterBtn').hidden = true;
  document.getElementById('camHud')?.setAttribute('hidden', '');
  document.getElementById('camCountdown')?.setAttribute('hidden', '');
}

async function startPostCamera(facing = camFacing) {
  if (!navigator.mediaDevices?.getUserMedia) {
    document.getElementById('openCamBtn').hidden = false;
    return false;
  }
  stopCam();
  camFacing = facing;
  try {
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing } }, audio: false });
    const v = document.getElementById('camVideo');
    v.srcObject = camStream;
    v.style.transform = facing === 'user' ? 'scaleX(-1)' : 'none';
    v.hidden = false;
    document.getElementById('camEmpty').hidden = true;
    document.getElementById('camPreview').hidden = true;
    document.getElementById('shutterBtn').hidden = false;
    document.getElementById('openCamBtn').hidden = true;
    document.getElementById('retakeBtn').hidden = true;
    document.getElementById('camHud')?.removeAttribute('hidden');
    document.getElementById('camDualBtn')?.classList.toggle('active', dualCamMode);
    if (typeof updateDualGuide === 'function') updateDualGuide();
    return true;
  } catch {
    document.getElementById('openCamBtn').hidden = false;
    return false;
  }
}

function resetCam() {
  stopCam();
  capturedImg = null;
  document.getElementById('camPreview').hidden = true;
  document.getElementById('camEmpty').hidden = false;
  document.getElementById('retakeBtn').hidden = true;
  document.getElementById('openCamBtn').hidden = false;
  document.getElementById('fileInput').value = '';
}

function openPostSheet(preselect = '') {
  const options = [
    { label: state.lang === 'id' ? 'Update harian (Pribadi)' : 'Daily check-in (Personal)', value: 'p::Daily check-in' },
    ...state.personalTasks.map((x) => ({ label: x.title, value: `p::${x.title}` })),
    ...state.groups.flatMap((g) => g.tasks.map((x) => ({ label: `${g.course} · ${x.title}`, value: `${g.id}::${x.title}` }))),
  ];
  // Also allow posting straight to a group even if it has no tasks yet
  state.groups.forEach((g) => {
    if (!g.tasks.length) options.push({ label: `${g.course} · ${g.name}`, value: `${g.id}::${g.name}` });
  });
  document.getElementById('postTaskSelect').innerHTML = options
    .map((o) => `<option value="${esc(o.value)}" ${o.label.includes(preselect) && preselect ? 'selected' : ''}>${esc(o.label)}</option>`)
    .join('');
  resetCam();
  selectedTagIds = [];
  selectedPostPrivacy = state.defaultPrivacy || 'public';
  document.querySelectorAll('[data-post-privacy]').forEach((b) => {
    b.classList.toggle('active', b.dataset.postPrivacy === selectedPostPrivacy);
  });
  document.getElementById('postSongSelect').innerHTML = `<option value="">— No track —</option>` +
    CURATED_SONGS.map((s) => `<option value="${s.id}">${esc(s.title)} — ${esc(s.artist)}</option>`).join('');
  document.getElementById('postSpotifyUrl').value = '';
  if (typeof window.__clearSelectedMusic === 'function') window.__clearSelectedMusic();
  else window.__selectedMusicTrack = null;
  const friends = state.members.filter((m) => m.id !== state.userId);
  const tagWrap = document.getElementById('postTagWrap');
  if (tagWrap) tagWrap.style.display = friends.length ? 'block' : 'none';
  document.getElementById('postTagChips').innerHTML = friends
    .map((m) => `<button class="opt" data-toggle-tag="${m.id}" type="button">@${esc(m.name.toLowerCase())}</button>`)
    .join('');
  document.getElementById('postSheet').classList.add('open');
  // Auto-open live camera immediately when tapping + (BeReal style!)
  setTimeout(() => startPostCamera('environment'), 160);
}

function closeSheet(id) {
  if (id === 'postSheet') stopCam();
  if (id === 'charSheet') stopSelfieCam();
  const el = document.getElementById(id);
  if (!el || !el.classList.contains('open')) return;
  clearTimeout(el._closeTid);
  el.classList.add('is-closing');
  el._closeTid = setTimeout(() => {
    el.classList.remove('open', 'is-closing');
  }, 210);
}

function openSocial(mode) {
  document.getElementById('socialTitle').textContent = mode === 'following' ? t('followingBtn') : `${t('followersWord')} (${state.followersCount})`;
  const list = mode === 'following' ? state.members.filter((m) => m.id !== state.userId && m.following) : state.members.filter((m) => m.id !== state.userId);
  document.getElementById('socialBody').innerHTML = list
    .map((m) => `<div class="sheet-item"><div class="sheet-item-left"><div class="av-sm">${humanSVG(m.avatar)}</div><div><div class="entry-name">${esc(m.name)}</div><div class="entry-meta">${esc(m.handle)}</div></div></div><button class="follow-btn ${m.following ? 'on' : ''}" data-follow="${m.id}" type="button">${m.following ? t('followingBtn') : t('follow')}</button></div>`)
    .join('');
  document.getElementById('socialSheet').classList.add('open');
}

function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.theme || 'light');
  document.querySelectorAll('[data-set-theme]').forEach((b) => {
    b.classList.toggle('active', b.dataset.setTheme === (state.theme || 'light'));
  });
}

function renderOnboarding() {
  const me = getMe();
  const obImg = document.getElementById('obAvatarImg');
  if (obImg) obImg.src = avatarImgUrl(me);
  const nameInp = document.getElementById('obNameInput');
  if (nameInp && document.activeElement !== nameInp) nameInp.value = me.name || '';
  const handleInp = document.getElementById('obHandleInput');
  if (handleInp && document.activeElement !== handleInp) handleInp.value = me.handle || '';
  document.getElementById('obGlassesBtn')?.classList.toggle('active', !!me.avatar.glasses);
  const obReal = document.getElementById('obRealPhotoBtn');
  if (obReal) {
    obReal.style.display = me.avatar.rawPhoto ? 'inline-flex' : 'none';
    obReal.classList.toggle('active', !!me.avatar.useRealPhoto);
  }
  document.getElementById('obStyleOpts').innerHTML = AVATAR_STYLES
    .map((s) => `<button class="opt ${(me.avatar.style || 'adventurer') === s.id ? 'active' : ''}" data-av-style="${s.id}" type="button">${s.label}</button>`)
    .join('');
  const obBg = document.getElementById('obBgSwatches');
  if (obBg) {
    obBg.innerHTML = BACKDROPS
      .map((c) => `<button class="sw ${me.avatar.bg === c ? 'active' : ''}" style="background:${c}" data-av="bg" data-val="${c}" type="button"></button>`)
      .join('');
  }
  document.querySelectorAll('[data-focus]').forEach((c) => c.classList.toggle('active', c.dataset.focus === state.focus));
  document.getElementById('obLangBtn').textContent = state.lang.toUpperCase();
}

function syncScreens() {
  document.getElementById('authScreen').classList.toggle('open', !state.signedIn);
  document.getElementById('onboardScreen').classList.toggle('open', state.signedIn && !state.onboarded);
}

function startOnboarding() {
  state.signedIn = true;
  state.onboarded = false;
  document.getElementById('obStep1').classList.add('active');
  document.getElementById('obStep2').classList.remove('active');
  document.getElementById('obDot1').classList.add('active');
  document.getElementById('obDot2').classList.remove('active');
  save();
  syncScreens();
  renderOnboarding();
}

function renderAll() {
  applyTheme();
  applyI18n();
  renderHeader();
  renderFeed();
  renderGroups();
  renderTasks();
  renderYou();
  renderOnboarding();
  syncScreens();
  switchTab(state.activeTab);
}

/* Events */
document.addEventListener('click', (e) => {
  const tab = e.target.closest('.tab-btn[data-tab]');
  if (tab) return switchTab(tab.dataset.tab);

  const langBtn = e.target.closest('[data-set-lang]');
  if (langBtn) { state.lang = langBtn.dataset.setLang; save(); return renderAll(); }

  const ff = e.target.closest('[data-feed-filter]');
  if (ff) {
    state.feedFilter = ff.dataset.feedFilter;
    document.querySelectorAll('[data-feed-filter]').forEach((b) => b.classList.toggle('active', b.dataset.feedFilter === state.feedFilter));
    save();
    return renderFeed();
  }

  const sg = e.target.closest('[data-select-group]');
  if (sg) {
    state.activeGroupId = sg.dataset.selectGroup;
    activeGroupTaskFilter = 'all';
    save();
    return renderGroups();
  }

  const accReq = e.target.closest('[data-accept-req]');
  if (accReq) {
    const n = state.notifications.find((x) => x.id === accReq.dataset.acceptReq);
    if (n && accReq.dataset.fromUid) {
      (async () => {
        const ok = window.paktFirebase?.acceptFollower
          ? await window.paktFirebase.acceptFollower(accReq.dataset.fromUid, n.fromName)
          : true;
        if (!ok) return;
        n.resolved = true;
        n.text = `${n.fromName || 'Someone'} is now following you.`;
        state.followersCount = (state.followersCount || 0) + 1;
        if (window.paktFirebase?.resolveNotif) window.paktFirebase.resolveNotif(n.id);
        if (window.paktFirebase?.sendNotif) {
          window.paktFirebase.sendNotif(accReq.dataset.fromUid, {
            type: 'follow_accepted',
            text: `${getMe().name || 'Someone'} accepted your follow request.`,
            fromUid: window.paktFirebase.auth?.currentUser?.uid || '',
            fromName: getMe().name || '',
          });
        }
        save();
        renderHeader();
        openNotifSheet();
        toast(state.lang === 'id' ? 'Permintaan diterima' : 'Follow request accepted');
      })();
    }
    return;
  }

  const decReq = e.target.closest('[data-decline-req]');
  if (decReq) {
    const n = state.notifications.find((x) => x.id === decReq.dataset.declineReq);
    (async () => {
      if (n?.fromUid && window.paktFirebase?.declineFollowRequest) {
        const ok = await window.paktFirebase.declineFollowRequest(n.fromUid);
        if (!ok) return;
      }
      if (n?.id && window.paktFirebase?.resolveNotif) {
        window.paktFirebase.resolveNotif(n.id);
      }
      state.notifications = state.notifications.filter((x) => x.id !== decReq.dataset.declineReq);
      save();
      renderHeader();
      openNotifSheet();
    })();
    return;
  }

  const stOpen = e.target.closest('[data-open-story]');
  if (stOpen) return openStoryViewer(stOpen.dataset.openStory);

  const prOpen = e.target.closest('[data-open-profile]');
  if (prOpen) return openUserProfile(prOpen.dataset.openProfile);

  const pdOpen = e.target.closest('[data-open-post-detail]');
  if (pdOpen) return openPostDetail(pdOpen.dataset.openPostDetail);

  const repBtn = e.target.closest('[data-reply-handle]');
  if (repBtn) {
    const h = repBtn.dataset.replyHandle || '';
    const inp = document.getElementById('pdCommentInput');
    if (inp) {
      inp.value = `${h} `;
      inp.focus();
    }
    return;
  }

  const fol = e.target.closest('[data-follow]');
  if (fol) {
    const m = getMember(fol.dataset.follow);
    const isPrivateAcct = m.privacy === 'private';
    if (!m.following && !m.requested) {
      if (isPrivateAcct) {
        (async () => {
          const ok = window.paktFirebase?.requestFollow
            ? await window.paktFirebase.requestFollow(m, getMe())
            : true;
          if (!ok) return;
          m.requested = true;
          if (window.paktFirebase?.sendNotif) {
            window.paktFirebase.sendNotif(m.id, {
              type: 'follow_request',
              text: `${getMe().name || 'Someone'} (${getMe().handle || '@me'}) requested to follow you.`,
              fromUid: window.paktFirebase.auth?.currentUser?.uid || '',
              fromName: getMe().name || '',
            });
          }
          save();
          renderHeader();
          renderFeed();
          if (document.getElementById('userProfileSheet').classList.contains('open') && viewingProfileUserId) openUserProfile(viewingProfileUserId);
          toast(state.lang === 'id' ? `Permintaan follow dikirim ke ${m.name}` : `Requested to follow ${m.name}`);
        })();
        return;
      } else {
        m.following = true;
        if (window.paktFirebase?.followUser) window.paktFirebase.followUser(m, getMe());
        if (window.paktFirebase?.sendNotif) {
          window.paktFirebase.sendNotif(m.id, {
            type: 'follow',
            text: `${getMe().name || 'Someone'} (${getMe().handle || '@me'}) started following you.`,
            fromUid: window.paktFirebase.auth?.currentUser?.uid || '',
            fromName: getMe().name || '',
          });
        }
        toast(state.lang === 'id' ? `Mengikuti ${m.name}` : `Following ${m.name}`);
      }
    } else if (m.requested && !m.following) {
      m.requested = false;
      if (window.paktFirebase?.cancelFollowRequest) window.paktFirebase.cancelFollowRequest(m.id);
    } else {
      m.following = false;
      m.requested = false;
      if (window.paktFirebase?.unfollowUser) window.paktFirebase.unfollowUser(m.id);
    }
    save();
    renderHeader();
    renderFeed();
    if (document.getElementById('socialSheet').classList.contains('open')) openSocial('following');
    if (document.getElementById('searchUsersSheet').classList.contains('open')) renderUserSearchResults(document.getElementById('userSearchInput').value);
    if (document.getElementById('userProfileSheet').classList.contains('open') && viewingProfileUserId) openUserProfile(viewingProfileUserId);
    return;
  }

  const gtf = e.target.closest('[data-gt-filter]');
  if (gtf) {
    activeGroupTaskFilter = gtf.dataset.gtFilter;
    return renderGroups();
  }

  const dbl = e.target.closest('[data-dbl-like]');
  if (dbl && !e.target.closest('.sound-fab')) {
    const now = Date.now();
    if (now - lastTapTime < 320) {
      const p = state.posts.find((x) => x.id === dbl.dataset.dblLike);
      if (p && !p.liked) {
        p.liked = true;
        p.likes = (p.likes || 0) + 1;
        if (window.paktFirebase?.toggleSharedLike) {
          window.paktFirebase.toggleSharedLike(p.id, true, p.authorId, p.caption);
        }
        save();
      }
      const burst = document.createElement('div');
      burst.className = 'heart-burst';
      burst.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-7-4.5-9.2-8.7C1.1 8.8 3.2 5 7 5c2.2 0 3.7 1.1 5 2.7C13.3 6.1 14.8 5 17 5c3.8 0 5.9 3.8 4.2 7.3C19 16.5 12 21 12 21z"/></svg>`;
      dbl.appendChild(burst);
      setTimeout(() => { burst.remove(); renderFeed(); }, 680);
    }
    lastTapTime = now;
    return;
  }

  const lk = e.target.closest('[data-like]');
  if (lk) {
    const p = state.posts.find((x) => x.id === lk.dataset.like);
    p.liked = !p.liked;
    p.likes = Math.max(0, (p.likes || 0) + (p.liked ? 1 : -1));
    if (window.paktFirebase?.toggleSharedLike) {
      window.paktFirebase.toggleSharedLike(p.id, p.liked, p.authorId, p.caption);
    }
    save();
    return renderFeed();
  }

  const rp = e.target.closest('[data-repost]');
  if (rp) {
    const p = state.posts.find((x) => x.id === rp.dataset.repost);
    p.reposted = !p.reposted;
    p.reposts = Math.max(0, (p.reposts || 0) + (p.reposted ? 1 : -1));
    if (window.paktFirebase?.toggleSharedRepost) {
      window.paktFirebase.toggleSharedRepost(p.id, p.reposted, p.authorId, p.caption);
    }
    save();
    renderFeed();
    return renderYou();
  }

  const sh = e.target.closest('[data-share-post]');
  if (sh) {
    const post = state.posts.find((x) => x.id === sh.dataset.sharePost);
    return sharePostAsBeRealCard(post);
  }

  const cm = e.target.closest('[data-comment-post]');
  if (cm) return renderCommentsSheet(cm.dataset.commentPost);

  const avStyle = e.target.closest('[data-av-style]');
  if (avStyle) {
    getMe().avatar.useRealPhoto = false;
    getMe().avatar.style = avStyle.dataset.avStyle;
    save();
    renderYou();
    renderGroups();
    renderOnboarding();
    return renderFeed();
  }

  const aud = e.target.closest('[data-toggle-audio]');
  if (aud) return (window.playSongPreview || playSongPreview)(aud.dataset.toggleAudio);

  const pm = e.target.closest('[data-profile-month]');
  if (pm) {
    state.selectedProfileMonth = pm.dataset.profileMonth;
    save();
    return renderYou();
  }

  const spr = e.target.closest('[data-set-privacy]');
  if (spr) {
    state.defaultPrivacy = spr.dataset.setPrivacy;
    save();
    renderYou();
    return toast(`${t('defaultPrivacy')}: ${spr.textContent}`);
  }

  const ppr = e.target.closest('[data-post-privacy]');
  if (ppr) {
    selectedPostPrivacy = ppr.dataset.postPrivacy;
    document.querySelectorAll('[data-post-privacy]').forEach((b) => b.classList.toggle('active', b.dataset.postPrivacy === selectedPostPrivacy));
    return;
  }

  const ep = e.target.closest('[data-edit-post]');
  if (ep) {
    const post = state.posts.find((x) => x.id === ep.dataset.editPost);
    if (!post || post.authorId !== state.userId) return;
    editingPostId = post.id;
    editingPostPrivacy = post.visibility || 'public';
    document.getElementById('editPostCaption').value = post.caption || '';
    document.getElementById('editPostLink').value = post.link || '';
    document.querySelectorAll('[data-edit-privacy]').forEach((b) => {
      b.classList.toggle('active', b.dataset.editPrivacy === editingPostPrivacy);
    });
    document.getElementById('editPostSheet').classList.add('open');
    return;
  }

  const epr = e.target.closest('[data-edit-privacy]');
  if (epr) {
    editingPostPrivacy = epr.dataset.editPrivacy;
    document.querySelectorAll('[data-edit-privacy]').forEach((b) => {
      b.classList.toggle('active', b.dataset.editPrivacy === editingPostPrivacy);
    });
    return;
  }

  const pt = e.target.closest('[data-profile-tab]');
  if (pt) {
    state.activeProfileTab = pt.dataset.profileTab;
    state.selectedProfileMonth = 'all';
    save();
    return renderYou();
  }

  const tg = e.target.closest('[data-toggle-tag]');
  if (tg) {
    const id = tg.dataset.toggleTag;
    const i = selectedTagIds.indexOf(id);
    if (i >= 0) selectedTagIds.splice(i, 1);
    else selectedTagIds.push(id);
    tg.classList.toggle('active', selectedTagIds.includes(id));
    return;
  }

  const delG = e.target.closest('[data-del-gtask]');
  if (delG) {
    const g = getGroup();
    if (!g) return;
    const removedIdx = g.tasks.findIndex((x) => x.id === delG.dataset.delGtask);
    if (removedIdx < 0) return;
    const [removed] = g.tasks.splice(removedIdx, 1);
    if (window.paktFirebase?.syncGroup) window.paktFirebase.syncGroup(g);
    save();
    renderGroups();
    renderTasks();
    return toast(t('taskRemoved'), () => {
      g.tasks.splice(removedIdx, 0, removed);
      if (window.paktFirebase?.syncGroup) window.paktFirebase.syncGroup(g);
      save();
      renderGroups();
      renderTasks();
    });
  }

  const delMyG = e.target.closest('[data-del-my-gtask]');
  if (delMyG) {
    const [gid, tid] = delMyG.dataset.delMyGtask.split('::');
    const g = state.groups.find((x) => x.id === gid);
    if (!g) return;
    const removedIdx = (g.tasks || []).findIndex((x) => x.id === tid);
    if (removedIdx < 0) return;
    const [removed] = g.tasks.splice(removedIdx, 1);
    if (window.paktFirebase?.syncGroup) window.paktFirebase.syncGroup(g);
    save();
    renderGroups();
    renderTasks();
    return toast(t('taskRemoved'), () => {
      g.tasks.splice(removedIdx, 0, removed);
      if (window.paktFirebase?.syncGroup) window.paktFirebase.syncGroup(g);
      save();
      renderGroups();
      renderTasks();
    });
  }

  const delSub = e.target.closest('[data-del-sub]');
  if (delSub) {
    const [tid, sid] = delSub.dataset.delSub.split('::');
    const g = getGroup();
    const task = g?.tasks.find((x) => x.id === tid);
    if (task && Array.isArray(task.subtasks)) {
      task.subtasks = task.subtasks.filter((s) => s.id !== sid);
      if (window.paktFirebase?.syncGroup) window.paktFirebase.syncGroup(g);
      save();
      renderGroups();
      return toast(state.lang === 'id' ? 'Sub-bab dihapus' : 'Sub-step removed');
    }
    return;
  }

  const delPlan = e.target.closest('[data-del-plan]');
  if (delPlan) {
    const idx = Number(delPlan.dataset.delPlan);
    pendingPlanTasks.splice(idx, 1);
    renderPlanPreview();
    return;
  }

  const delP = e.target.closest('[data-del-ptask]');
  if (delP) {
    const removedIdx = state.personalTasks.findIndex((x) => x.id === delP.dataset.delPtask);
    if (removedIdx < 0) return;
    const [removed] = state.personalTasks.splice(removedIdx, 1);
    save();
    renderTasks();
    return toast(t('taskRemoved'), () => {
      state.personalTasks.splice(removedIdx, 0, removed);
      save();
      renderTasks();
    });
  }

  const ndg = e.target.closest('[data-nudge-gtask]');
  if (ndg) {
    const g = getGroup();
    const task = g.tasks.find((x) => x.id === ndg.dataset.nudgeGtask);
    const owner = task?.ownerId ? getMember(task.ownerId) : null;
    if (owner) {
      const me = getMe();
      const msg = `reminded you to work on "${task.title}" (${g.course}).`;
      if (window.paktFirebase?.sendNotif) {
        window.paktFirebase.sendNotif(owner.id, {
          type: 'reminder',
          fromUid: window.paktFirebase.auth?.currentUser?.uid || '',
          fromName: me?.name || 'Teammate',
          text: msg,
        });
      }
      state.notifications.unshift({
        id: `n_${Date.now()}`,
        type: 'follow',
        fromName: 'You',
        text: `reminded ${owner.name} on "${task.title}".`,
        time: state.lang === 'id' ? 'Baru saja' : 'Now',
      });
      save();
      renderHeader();
      toast(`${t('nudgeSent')} → ${owner.name}`);
    }
    return;
  }

  const expBtn = e.target.closest('[data-expand-task]');
  if (expBtn) {
    const tid = expBtn.dataset.expandTask;
    if (expandedTaskIds.has(tid)) expandedTaskIds.delete(tid);
    else expandedTaskIds.add(tid);
    return renderGroups();
  }

  const togSub = e.target.closest('[data-toggle-sub]');
  if (togSub) {
    const [tid, sid] = togSub.dataset.toggleSub.split('::');
    const g = getGroup();
    const task = g?.tasks.find((x) => x.id === tid);
    const sub = task?.subtasks?.find((s) => s.id === sid);
    if (sub) {
      sub.done = !sub.done;
      if (task.subtasks.length && task.subtasks.every((s) => s.done)) task.status = 'done';
      if (window.paktFirebase?.syncGroup) window.paktFirebase.syncGroup(g);
      save();
      renderGroups();
    }
    return;
  }

  const cyc = e.target.closest('[data-cycle-gtask]');
  if (cyc) {
    const g = getGroup();
    if (!g) return;
    const task = g.tasks.find((x) => x.id === cyc.dataset.cycleGtask);
    if (!task) return;
    const ord = ['todo', 'doing', 'stuck', 'done'];
    task.status = ord[(ord.indexOf(task.status) + 1) % ord.length];
    if (window.paktFirebase?.syncGroup) window.paktFirebase.syncGroup(g);
    save();
    renderGroups();
    renderTasks();
    if (task.status === 'done') {
      const allDone = g.tasks.length > 0 && g.tasks.every((x) => x.status === 'done');
      triggerCelebrate(
        allDone ? t('pikoAllDoneTitle') : t('pikoDoneTitle'),
        allDone ? t('pikoAllDoneSub') : t('pikoDoneSub')
      );
    }
    return;
  }

  const cycMyG = e.target.closest('[data-cycle-my-gtask]');
  if (cycMyG) {
    const [gid, tid] = cycMyG.dataset.cycleMyGtask.split('::');
    const g = state.groups.find((x) => x.id === gid);
    const task = g?.tasks?.find((x) => x.id === tid);
    if (!task) return;
    const ord = ['todo', 'doing', 'stuck', 'done'];
    task.status = ord[(ord.indexOf(task.status) + 1) % ord.length];
    if (window.paktFirebase?.syncGroup) window.paktFirebase.syncGroup(g);
    save();
    renderGroups();
    renderTasks();
    if (task.status === 'done') {
      const allDone = g.tasks.length > 0 && g.tasks.every((x) => x.status === 'done');
      triggerCelebrate(
        allDone ? t('pikoAllDoneTitle') : t('pikoDoneTitle'),
        allDone ? t('pikoAllDoneSub') : t('pikoDoneSub')
      );
    }
    return;
  }

  const jumpGrp = e.target.closest('[data-jump-group]');
  if (jumpGrp) {
    state.activeGroupId = jumpGrp.dataset.jumpGroup;
    activeGroupTaskFilter = 'all';
    save();
    renderGroups();
    switchTab('groups');
    return;
  }

  const restoreGrp = e.target.closest('[data-restore-group]');
  if (restoreGrp) {
    const g = state.groups.find((x) => x.id === restoreGrp.dataset.restoreGroup);
    if (g) {
      g.archived = false;
      state.activeGroupId = g.id;
      if (window.paktFirebase?.syncGroup) window.paktFirebase.syncGroup(g);
      save();
      renderGroups();
      renderTasks();
      toast(state.lang === 'id' ? `Grup "${g.name}" dipulihkan` : `Restored "${g.name}"`);
    }
    return;
  }

  const delArchGrp = e.target.closest('[data-del-group-id]');
  if (delArchGrp) {
    const g = state.groups.find((x) => x.id === delArchGrp.dataset.delGroupId);
    if (g) deleteGroupWithConfirm(g);
    return;
  }

  const pf = e.target.closest('[data-proof-ptask]');
  if (pf) {
    const task = state.personalTasks.find((x) => x.id === pf.dataset.proofPtask);
    return openPostSheet(task.title);
  }

  const icsG = e.target.closest('[data-ics-gtask]');
  if (icsG) {
    const g = getGroup();
    const task = g.tasks.find((x) => x.id === icsG.dataset.icsGtask);
    return exportIcs(`${g.name}: ${task.title}`, task.due, g.course);
  }

  const icsP = e.target.closest('[data-ics-ptask]');
  if (icsP) {
    const task = state.personalTasks.find((x) => x.id === icsP.dataset.icsPtask);
    return exportIcs(task.title, task.due, 'Bareng');
  }

  const av = e.target.closest('[data-av]');
  if (av) {
    getMe().avatar[av.dataset.av] = av.dataset.val;
    save();
    renderYou();
    renderGroups();
    renderOnboarding();
    return renderFeed();
  }

  const th = e.target.closest('[data-set-theme]');
  if (th) {
    state.theme = th.dataset.setTheme;
    save();
    return applyTheme();
  }

  const fc = e.target.closest('[data-focus]');
  if (fc) {
    state.focus = fc.dataset.focus;
    document.querySelectorAll('[data-focus]').forEach((b) => b.classList.toggle('active', b.dataset.focus === state.focus));
    save();
    return;
  }

  const cls = e.target.closest('[data-close]');
  if (cls) return closeSheet(cls.dataset.close);
  if (e.target.classList.contains('overlay')) closeSheet(e.target.id);
});

document.getElementById('quickLangBtn').addEventListener('click', () => { state.lang = state.lang === 'en' ? 'id' : 'en'; save(); renderAll(); });
document.getElementById('brandBtn').addEventListener('click', () => switchTab('feed'));
document.getElementById('streakBtn').addEventListener('click', () => switchTab('tasks'));
document.getElementById('fabPostBtn').addEventListener('click', () => openPostSheet());
document.getElementById('openSocialBtn').addEventListener('click', () => openSocial('following'));
document.getElementById('followingBtn').addEventListener('click', () => openSocial('following'));
document.getElementById('followersBtn').addEventListener('click', () => openSocial('followers'));
document.getElementById('openSpinBtn').addEventListener('click', openSpinSheet);
document.getElementById('openNewGroupBtn').addEventListener('click', () => document.getElementById('newGroupSheet').classList.add('open'));
document.getElementById('pikoStrip').addEventListener('click', () => {
  const lines = state.lang === 'id'
    ? ['Semangat! Satu langkah kecil dulu.', 'Jangan lupa minum air ya!', 'Satu update hari ini = streak aman.', 'Kalau macet, colek temanmu aja!']
    : ['One tiny task beats zero!', 'Drink some water real quick.', 'One proof post keeps your streak alive.', 'Stuck? Hit Nudge on a teammate.'];
  const pick = lines[Math.floor(Math.random() * lines.length)];
  document.getElementById('pikoStripMsg').textContent = pick;
  const svgWrap = document.getElementById('pikoStripSvg');
  svgWrap.innerHTML = pikoSVG('happy');
  setTimeout(() => renderGroups(), 1600);
});

document.getElementById('openPlanBtn').addEventListener('click', () => {
  if (!getGroup()) return toast(state.lang === 'id' ? 'Buat grup dulu ya!' : 'Create a group first');
  document.getElementById('planSheet').classList.add('open');
});

function setBriefMode(mode) {
  briefInputMode = mode === 'file' ? 'file' : 'text';
  document.getElementById('briefTabText')?.classList.toggle('active', briefInputMode === 'text');
  document.getElementById('briefTabFile')?.classList.toggle('active', briefInputMode === 'file');
  const tp = document.getElementById('briefTextPanel');
  const fp = document.getElementById('briefFilePanel');
  if (tp) tp.style.display = briefInputMode === 'text' ? 'block' : 'none';
  if (fp) fp.style.display = briefInputMode === 'file' ? 'block' : 'none';
}

function updateBriefFileUI() {
  const dz = document.getElementById('briefDropzone');
  const card = document.getElementById('briefFileCard');
  if (!dz || !card) return;
  if (pendingBriefPdf) {
    dz.style.display = 'none';
    card.style.display = 'flex';
    document.getElementById('briefFileName').textContent = pendingBriefPdf.name;
    const info = pendingBriefPdf.text
      ? (state.lang === 'id'
          ? `${pendingBriefPdf.pages || 1} hal · ${pendingBriefPdf.text.length.toLocaleString()} karakter siap dibaca AI`
          : `${pendingBriefPdf.pages || 1} pg · ${pendingBriefPdf.text.length.toLocaleString()} chars ready for AI`)
      : (state.lang === 'id' ? 'PDF scan — akan dibaca lewat cadangan AI' : 'Scanned PDF — will use AI fallback');
    document.getElementById('briefFileMeta').textContent = info;
  } else {
    dz.style.display = 'flex';
    card.style.display = 'none';
  }
}

async function ensurePdfJs() {
  if (window.pdfjsLib) return window.pdfjsLib;
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    s.onload = resolve;
    s.onerror = () => reject(new Error('Failed to load PDF reader'));
    document.head.appendChild(s);
  });
  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }
  return window.pdfjsLib;
}

async function extractPdfText(file) {
  const pdfjs = await ensurePdfJs();
  const buf = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: buf }).promise;
  const maxPages = Math.min(doc.numPages, 25);
  const chunks = [];
  for (let p = 1; p <= maxPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const line = tc.items.map((it) => it.str || '').join(' ').replace(/\s+/g, ' ').trim();
    if (line) chunks.push(line);
    if (chunks.join('\n').length > 12000) break;
  }
  return { text: chunks.join('\n\n').slice(0, 12000), pages: doc.numPages };
}

document.getElementById('briefTabText')?.addEventListener('click', () => setBriefMode('text'));
document.getElementById('briefTabFile')?.addEventListener('click', () => setBriefMode('file'));
document.getElementById('clearBriefFileBtn')?.addEventListener('click', () => {
  pendingBriefPdf = null;
  document.getElementById('briefFileInput').value = '';
  updateBriefFileUI();
});

document.getElementById('briefFileInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  setBriefMode('file');
  if (file.name.toLowerCase().endsWith('.pdf')) {
    const dropTitle = document.getElementById('briefDropTitle');
    const orig = dropTitle ? dropTitle.textContent : '';
    if (dropTitle) dropTitle.textContent = state.lang === 'id' ? 'Membaca isi PDF…' : 'Reading PDF text…';
    try {
      const extracted = await extractPdfText(file);
      let b64 = '';
      if (!extracted.text) {
        b64 = await new Promise((resolve) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result || '').split(',')[1] || '');
          r.readAsDataURL(file);
        });
      }
      pendingBriefPdf = { name: file.name, text: extracted.text, pages: extracted.pages, base64: b64 };
      updateBriefFileUI();
      toast(extracted.text
        ? (state.lang === 'id' ? `PDF berhasil dibaca (${extracted.pages} hal)!` : `PDF extracted (${extracted.pages} pages)!`)
        : (state.lang === 'id' ? 'PDF tanpa teks — siap pakai cadangan AI' : 'Scanned PDF attached'));
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        const b64 = String(reader.result || '').split(',')[1] || '';
        pendingBriefPdf = { name: file.name, text: '', pages: 0, base64: b64 };
        updateBriefFileUI();
        toast(state.lang === 'id' ? 'PDF dilampirkan (mode cadangan)' : 'PDF attached (fallback mode)');
      };
      reader.readAsDataURL(file);
    } finally {
      if (dropTitle) dropTitle.textContent = orig || 'Tap to choose PDF or TXT';
    }
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const txt = String(reader.result || '').slice(0, 12000);
    pendingBriefPdf = { name: file.name, text: txt, pages: 1, base64: '' };
    updateBriefFileUI();
    toast(`Loaded ${file.name}`);
  };
  reader.readAsText(file);
});

document.getElementById('generatePlanBtn').addEventListener('click', async () => {
  const isFile = briefInputMode === 'file';
  const typedText = document.getElementById('briefTextInput').value.trim();
  const payloadText = isFile ? (pendingBriefPdf?.text || '') : typedText;
  const payloadB64 = isFile ? (pendingBriefPdf?.text ? '' : (pendingBriefPdf?.base64 || '')) : '';
  const payloadName = isFile ? (pendingBriefPdf?.name || '') : '';

  if (!payloadText && !payloadB64) {
    return toast(isFile
      ? (state.lang === 'id' ? 'Upload file PDF atau TXT dulu ya!' : 'Upload a PDF or TXT file first')
      : (state.lang === 'id' ? 'Isi brief tugasnya dulu ya!' : 'Paste your assignment brief first'));
  }
  const btn = document.getElementById('generatePlanBtn');
  const origLabel = btn.textContent;
  btn.disabled = true;
  btn.textContent = state.lang === 'id' ? 'AI sedang membaca & memecah tugas…' : 'AI is reading & splitting tasks…';

  try {
    const g = getGroup();
    const idToken = await window.paktFirebase?.auth?.currentUser?.getIdToken?.().catch(() => '');
    const headers = { 'Content-Type': 'application/json' };
    if (idToken) headers.Authorization = `Bearer ${idToken}`;
    const res = await fetch('/api/split', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        text: payloadText,
        pdfBase64: payloadB64,
        pdfName: payloadName,
        memberCount: g ? Math.max(1, g.memberIds.length, Number(g.targetSize) || 1) : 3,
        lang: state.lang,
        groupDue: g?.due || '',
        today: localDateIso(),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && Array.isArray(data.tasks) && data.tasks.length) {
      const todayIso = localDateIso();
      const startMs = new Date(`${todayIso}T12:00:00`).getTime();
      const rawEndMs = g?.due ? new Date(`${g.due}T12:00:00`).getTime() : startMs + 7 * 86400000;
      // Leave a 1-day anti-deadliner buffer when timeline >= 2 days
      const endMs = rawEndMs - startMs >= 2 * 86400000 ? rawEndMs - 86400000 : Math.max(startMs, rawEndMs);
      const totalTasks = data.tasks.length;
      const validIsoDate = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.trim()) ? d.trim() : '';
      const spreadDate = (idx, count, fromMs, toMs) => {
        if (count <= 1 || toMs <= fromMs) return localDateIso(new Date(toMs));
        const ratio = idx / (count - 1);
        return localDateIso(new Date(fromMs + Math.round((toMs - fromMs) * ratio)));
      };

      pendingPlanTasks = data.tasks.map((tk, i) => {
        const taskDue = validIsoDate(tk.due) || spreadDate(i, totalTasks, startMs, endMs);
        const prevDueMs = i === 0 ? startMs : new Date(`${spreadDate(i - 1, totalTasks, startMs, endMs)}T12:00:00`).getTime();
        const taskDueMs = new Date(`${taskDue}T12:00:00`).getTime();
        const rawSubs = Array.isArray(tk.subtasks) ? tk.subtasks : [];
        return {
          title: String(tk.title || 'Task').slice(0, 72),
          level: ['light', 'med', 'heavy'].includes(tk.level) ? tk.level : 'med',
          pts: Number(tk.pts) || (tk.level === 'heavy' ? 3 : tk.level === 'light' ? 1 : 2),
          due: taskDue,
          note: String(tk.note || ''),
          subtasks: rawSubs.map((st, idx) => {
            const stTitle = typeof st === 'object' && st ? String(st.title || '') : String(st || '');
            const stDue = (typeof st === 'object' && validIsoDate(st.due))
              || spreadDate(idx, rawSubs.length, Math.min(prevDueMs, taskDueMs), taskDueMs);
            return {
              id: `st_${Date.now()}_${i}_${idx}`,
              title: stTitle || `Step ${idx + 1}`,
              due: stDue,
              done: false,
            };
          }),
        };
      });
      renderPlanPreview();
      toast(state.lang === 'id' ? `Dibuat oleh AI (${data.model || 'fast'})!` : `Crafted by AI (${data.model || 'fast'})!`);
      return;
    }
    const errMsg = data?.detail ? `${data.error}: ${data.detail}` : (data?.error || `HTTP ${res.status}`);
    throw new Error(errMsg);
  } catch (err) {
    const wrap = document.getElementById('planPreviewWrap');
    const list = document.getElementById('planPreviewList');
    if (wrap && list) {
      wrap.style.display = 'block';
      document.getElementById('planTotalPts').textContent = 'AI error';
      list.innerHTML = `<div class="plan-card" style="background:var(--bad-bg);color:var(--bad)"><div class="plan-card-title">AI belum merespons</div><div class="plan-desc" style="color:var(--bad)">${esc(err?.message || 'Unknown error')}</div></div>`;
    }
    toast(state.lang === 'id' ? 'AI gagal — cek pesan merah di bawah' : 'AI failed — see error below');
  } finally {
    btn.disabled = false;
    btn.textContent = origLabel;
  }
});

document.getElementById('applyAndSpinPlanBtn').addEventListener('click', () => {
  if (!pendingPlanTasks.length) return;
  const g = getGroup();
  pendingPlanTasks.forEach((tk, i) => {
    g.tasks.push({
      id: `gt_${Date.now()}_${i}`,
      title: tk.title,
      note: tk.note,
      pts: tk.pts,
      subtasks: tk.subtasks || [],
      ownerId: null,
      status: 'todo',
      due: `${tk.due || g.due}T18:00`,
    });
  });
  runFairSpinAll(g);
  if (window.paktFirebase?.syncGroup) window.paktFirebase.syncGroup(g);
  pendingPlanTasks = [];
  pendingBriefPdf = null;
  const fIn = document.getElementById('briefFileInput');
  if (fIn) fIn.value = '';
  updateBriefFileUI();
  document.getElementById('planPreviewWrap').style.display = 'none';
  document.getElementById('briefTextInput').value = '';
  closeSheet('planSheet');
  save();
  renderGroups();
  renderTasks();
  triggerCelebrate(t('fairSpinDoneTitle'), t('fairSpinDoneSub'));
});

async function deleteGroupWithConfirm(g) {
  if (!g) return;
  const msg = state.lang === 'id'
    ? `Hapus grup "${g.name}"? Tindakan ini akan menghapus grup dari HP-mu (dan semua anggota jika kamu pembuat grup).`
    : `Delete group "${g.name}"? This removes it from your phone (and for all members if you created it).`;
  if (!window.confirm(msg)) return;
  if (window.paktFirebase?.deleteGroup) await window.paktFirebase.deleteGroup(g);
  state.groups = state.groups.filter((x) => x.id !== g.id);
  state.activeGroupId = activeGroupsList()[0]?.id || null;
  activeGroupTaskFilter = 'all';
  closeSheet('inviteSheet');
  save();
  renderGroups();
  renderTasks();
  toast(state.lang === 'id' ? `Grup "${g.name}" dihapus` : `Deleted "${g.name}"`);
}

document.getElementById('deleteGroupBtn')?.addEventListener('click', () => deleteGroupWithConfirm(getGroup()));
document.getElementById('deleteGroupDirectBtn')?.addEventListener('click', () => deleteGroupWithConfirm(getGroup()));
document.getElementById('archiveGroupDirectBtn')?.addEventListener('click', () => {
  const g = getGroup();
  if (!g) return;
  g.archived = true;
  if (window.paktFirebase?.syncGroup) window.paktFirebase.syncGroup(g);
  state.activeGroupId = activeGroupsList()[0]?.id || null;
  activeGroupTaskFilter = 'all';
  save();
  renderGroups();
  renderTasks();
  toast(state.lang === 'id' ? `Grup "${g.name}" diarsipkan` : `Archived "${g.name}"`);
});

document.getElementById('fairSpinAllBtn').addEventListener('click', () => {
  const g = getGroup();
  if (!g.tasks.length) return;
  runFairSpinAll(g);
  save();
  renderFairSummary(g);
  renderGroups();
  renderTasks();
  closeSheet('spinSheet');
  triggerCelebrate(t('fairSpinDoneTitle'), t('fairSpinDoneSub'));
});

function openUserProfile(memberId) {
  if (memberId === state.userId) return switchTab('you');
  const m = getMember(memberId);
  if (!m) return;
  viewingProfileUserId = memberId;
  document.getElementById('upHandle').textContent = m.handle || '@user';
  document.getElementById('upAvatar').innerHTML = avatarWithWorkload(m);
  document.getElementById('upName').textContent = m.name || 'Friend';
  document.getElementById('upBio').textContent = m.bio || '';
  const userPosts = state.posts.filter((p) => p.authorId === memberId && p.visibility !== 'private');
  document.getElementById('upFollowers').textContent = m.followersCount ?? (m.following ? 1 : 0);
  document.getElementById('upFollowing').textContent = m.followingCount ?? 0;
  document.getElementById('upPostsCount').textContent = userPosts.length;
  const fBtn = document.getElementById('upFollowBtn');
  fBtn.textContent = m.following ? t('followingBtn') : m.requested ? (state.lang === 'id' ? 'Diminta' : 'Requested') : t('follow');
  fBtn.dataset.follow = m.id;
  fBtn.style.background = m.following || m.requested ? 'var(--subtle)' : 'var(--ink)';
  fBtn.style.color = m.following || m.requested ? 'var(--ink)' : 'var(--bg)';
  document.getElementById('upPostsGrid').innerHTML = userPosts.length
    ? userPosts.map((p) => {
        const si = safeImageSrc(p.imageData);
        return si
          ? `<div class="pgrid-card"><img src="${esc(si)}" alt="" /></div>`
          : `<div class="pgrid-card"><span class="eyebrow">${esc(p.month || p.timeLabel)}</span><div class="pgrid-card-quote">${esc(p.caption)}</div><span class="meta">${esc(p.taskTitle)}</span></div>`;
      }).join('')
    : `<p class="meta" style="grid-column:1/-1;text-align:center;padding:24px 0">${state.lang === 'id' ? 'Belum ada update publik.' : 'No public updates yet.'}</p>`;
  document.getElementById('userProfileSheet').classList.add('open');
}

function closeStoryViewer() {
  clearTimeout(viewingStoryTimer);
  document.getElementById('storyViewer').classList.remove('open');
}

function renderStoryFrame() {
  const m = getMember(viewingStoryUserId);
  const stories = state.posts.filter((p) => p.authorId === viewingStoryUserId && (p.visibility !== 'private' || viewingStoryUserId === state.userId));
  if (!stories.length) {
    closeStoryViewer();
    return openUserProfile(viewingStoryUserId);
  }
  if (viewingStoryIdx >= stories.length) { closeStoryViewer(); return; }
  const s = stories[viewingStoryIdx];
  const myUid = window.paktFirebase?.auth?.currentUser?.uid;
  const isMyStory = viewingStoryUserId === state.userId || (myUid && viewingStoryUserId === myUid);

  // Record view in Firestore when someone else watches your story!
  if (!isMyStory && window.paktFirebase?.markPostViewed && s.id) {
    window.paktFirebase.markPostViewed(s.id);
  }

  const svViewers = document.getElementById('svViewersBtn');
  if (svViewers) {
    const vCount = Array.isArray(s.viewedBy) ? new Set(s.viewedBy).size : 0;
    svViewers.style.display = isMyStory ? '' : 'none';
    svViewers.textContent = state.lang === 'id' ? `👁 ${vCount} dilihat` : `👁 ${vCount} views`;
    svViewers.dataset.storyPostId = s.id;
  }

  document.getElementById('svProgressBar').innerHTML = stories.map((_, i) =>
    `<span class="sv-seg ${i < viewingStoryIdx ? 'done' : i === viewingStoryIdx ? 'active' : ''}"><span class="sv-seg-fill"></span></span>`
  ).join('');
  document.getElementById('svAvatar').innerHTML = avatarWithWorkload(m);
  document.getElementById('svName').textContent = m.name || 'You';
  document.getElementById('svTime').textContent = formatPostTime(s);
  const safeStoryImg = safeImageSrc(s.imageData);
  document.getElementById('svBody').innerHTML = safeStoryImg
    ? `<img src="${esc(safeStoryImg)}" alt="" /><div class="sv-caption-bar">${esc(s.caption)}</div>`
    : `<div class="eyebrow" style="color:rgba(255,255,255,0.65);margin-bottom:8px">${esc(s.taskTitle)}</div><div style="font-size:1.2rem;font-weight:700;line-height:1.35">${esc(s.caption)}</div>`;
  clearTimeout(viewingStoryTimer);
  viewingStoryTimer = setTimeout(() => { viewingStoryIdx += 1; renderStoryFrame(); }, 5000);
}

function openStoryViewer(memberId) {
  viewingStoryUserId = memberId;
  viewingStoryIdx = 0;
  // Mark latest story as SEEN so orange ring turns soft gray immediately!
  const mPosts = state.posts.filter((p) => p.authorId === memberId && (p.visibility !== 'private' || memberId === state.userId));
  if (mPosts.length) {
    if (!state.seenStories) state.seenStories = {};
    state.seenStories[memberId] = mPosts[0].id;
    save();
    renderFeed();
  }
  document.getElementById('storyViewer').classList.add('open');
  renderStoryFrame();
}

document.getElementById('svViewersBtn')?.addEventListener('click', (e) => {
  const pid = e.currentTarget.dataset.storyPostId;
  clearTimeout(viewingStoryTimer);
  closeStoryViewer();
  if (pid) openPostDetail(pid);
});
document.getElementById('svCloseBtn')?.addEventListener('click', closeStoryViewer);
document.getElementById('svBody')?.addEventListener('click', () => { viewingStoryIdx += 1; renderStoryFrame(); });
document.getElementById('svAuthorBtn')?.addEventListener('click', () => { closeStoryViewer(); openUserProfile(viewingStoryUserId); });
document.getElementById('svViewProfileBtn')?.addEventListener('click', () => { closeStoryViewer(); openUserProfile(viewingStoryUserId); });

/* Frosted-Glass Ambient IG Story Share Card (1080×1920, matches 1:1 Dual Cam!) */
async function sharePostAsBeRealCard(post) {
  if (!post) return;
  const author = getMember(post.authorId);
  const W = 1080;
  const H = 1920;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  let loadedImg = null;
  const safeCardImg = safeImageSrc(post.imageData);
  if (safeCardImg) {
    loadedImg = await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = safeCardImg;
    });
  }

  // 1. Clean obsidian-to-charcoal luxury gradient with subtle ember/slate ambient glow
  //    (zero duplicated photo, works identically on iOS Safari & Android — glass card pops!)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0, '#1B1A1E');
  baseGrad.addColorStop(0.5, '#0D0D0F');
  baseGrad.addColorStop(1, '#060607');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  const emberGlow = ctx.createRadialGradient(W * 0.22, H * 0.22, 40, W * 0.22, H * 0.22, 760);
  emberGlow.addColorStop(0, 'rgba(229, 77, 46, 0.24)');
  emberGlow.addColorStop(0.55, 'rgba(229, 77, 46, 0.06)');
  emberGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = emberGlow;
  ctx.fillRect(0, 0, W, H);

  const slateGlow = ctx.createRadialGradient(W * 0.85, H * 0.72, 60, W * 0.85, H * 0.72, 740);
  slateGlow.addColorStop(0, 'rgba(120, 132, 160, 0.16)');
  slateGlow.addColorStop(0.6, 'rgba(60, 68, 86, 0.05)');
  slateGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = slateGlow;
  ctx.fillRect(0, 0, W, H);

  // 2. Elevated frosted-glass card container
  const cardX = 76;
  const cardW = W - cardX * 2;
  const cardY = 238;
  const cardH = 1368;
  const cardR = 50;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 64;
  ctx.shadowOffsetY = 24;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, cardR);
  ctx.fill();
  ctx.restore();

  // Glass top sheen gradient + crisp highlight rim
  const sheen = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
  sheen.addColorStop(0, 'rgba(255,255,255,0.14)');
  sheen.addColorStop(0.35, 'rgba(255,255,255,0.03)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, cardR);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, cardR);
  ctx.stroke();

  // 3. Top header row inside glass card: "showd." + frosted date/handle pill
  const innerPad = 50;
  const innerX = cardX + innerPad;
  const innerW = cardW - innerPad * 2;
  const headY = cardY + 96;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 44px "Plus Jakarta Sans", Inter, sans-serif';
  ctx.fillText('showd', innerX, headY);
  const paktW = ctx.measureText('showd').width;
  ctx.fillStyle = '#E54D2E';
  ctx.fillText('.', innerX + paktW, headY);

  const dateStr = formatShareDateTime(post);
  const handleTxt = `${author.handle || '@showd'}  ·  ${dateStr}`;
  ctx.font = '600 24px Inter, sans-serif';
  const hpW = ctx.measureText(handleTxt).width + 44;
  const hpH = 52;
  const hpX = innerX + innerW - hpW;
  const hpY = headY - 36;
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.beginPath();
  ctx.roundRect(hpX, hpY, hpW, hpH, 999);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText(handleTxt, hpX + hpW / 2, hpY + 34);

  // 4. Hero 1:1 photo frame (matches our Snapchat-style Dual Cam 100%!)
  const photoY = cardY + 148;
  const photoSize = innerW;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.38)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 14;
  ctx.beginPath();
  ctx.roundRect(innerX, photoY, photoSize, photoSize, 36);
  ctx.fillStyle = '#141416';
  ctx.fill();
  ctx.restore();

  if (loadedImg) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(innerX, photoY, photoSize, photoSize, 36);
    ctx.clip();
    drawCoverImage(ctx, loadedImg, innerX, photoY, photoSize, photoSize);
    ctx.restore();
  } else {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 48px "Plus Jakarta Sans", Inter, sans-serif';
    ctx.fillText((post.caption || 'showd.').slice(0, 26), W / 2, photoY + photoSize / 2 + 16);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(innerX, photoY, photoSize, photoSize, 36);
  ctx.stroke();

  // 5. Caption + frosted-glass metadata pills
  let ty = photoY + photoSize + 84;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 42px "Plus Jakarta Sans", Inter, sans-serif';
  const words = (post.caption || '').split(' ');
  let line = '';
  let drawn = 0;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > innerW && line) {
      ctx.fillText(line, innerX, ty);
      line = w;
      ty += 54;
      drawn += 1;
      if (drawn >= 2) break;
    } else {
      line = test;
    }
  }
  if (line && drawn < 2) {
    ctx.fillText(line, innerX, ty);
    ty += 54;
  }

  // Frosted-glass pill row (Spotify song + task)
  let px = innerX;
  const pillY = ty + 20;
  const pillH = 62;
  ctx.font = '600 24px Inter, sans-serif';

  if (post.song?.title) {
    const sLabel = `${post.song.artist ? `${post.song.artist} — ` : ''}${post.song.title}`.slice(0, 32);
    const sw = Math.min(innerW, ctx.measureText(sLabel).width + 80);
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.beginPath();
    ctx.roundRect(px, pillY, sw, pillH, 999);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Spotify green dot
    ctx.fillStyle = '#1DB954';
    ctx.beginPath();
    ctx.arc(px + 30, pillY + pillH / 2, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(sLabel, px + 54, pillY + 39);
    px += sw + 14;
  }

  if (post.taskTitle) {
    const tLabel = `▸ ${post.taskTitle}`.slice(0, 26);
    const tw = ctx.measureText(tLabel).width + 48;
    const drawY = px + tw > innerX + innerW && px > innerX ? pillY + pillH + 14 : pillY;
    const drawX = drawY === pillY ? px : innerX;
    ctx.fillStyle = 'rgba(255,255,255,0.11)';
    ctx.beginPath();
    ctx.roundRect(drawX, drawY, Math.min(tw, innerW), pillH, 999);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(tLabel, drawX + 24, drawY + 39);
  }

  // 6. Quiet editorial footer + clickable-looking link pill below glass card
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.62)';
  ctx.font = '600 24px Inter, sans-serif';
  ctx.fillText('showd.  ·  show up, show proof', W / 2, cardY + cardH + 78);

  const linkTxt = 'showdapp.vercel.app';
  ctx.font = '700 26px Inter, sans-serif';
  const lw = ctx.measureText(linkTxt).width + 52;
  const lh = 52;
  const lx = (W - lw) / 2;
  const ly = cardY + cardH + 106;
  ctx.fillStyle = 'rgba(255,255,255,0.11)';
  ctx.beginPath();
  ctx.roundRect(lx, ly, lw, lh, 999);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(linkTxt, W / 2, ly + 35);

  c.toBlob(async (blob) => {
    if (!blob) return;
    const file = new File([blob], `pakt-${Date.now()}.png`, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'showd.' });
        return;
      } catch {}
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pakt-${Date.now()}.png`;
    a.click();
    URL.revokeObjectURL(url);
    toast(state.lang === 'id' ? 'Kartu share disimpan!' : 'Share card saved!');
  }, 'image/png');
}

/* Edit / Delete Post Handlers */
document.getElementById('editPostForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const post = state.posts.find((p) => p.id === editingPostId);
  if (!post) return;
  post.caption = document.getElementById('editPostCaption').value.trim();
  post.link = document.getElementById('editPostLink').value.trim();
  post.visibility = editingPostPrivacy;
  if (window.paktFirebase?.updateSharedPost) {
    window.paktFirebase.updateSharedPost(post.id, { caption: post.caption, link: post.link, visibility: post.visibility });
  }
  closeSheet('editPostSheet');
  if (activeDetailPostId === post.id) renderPostDetailBody(post);
  save();
  renderFeed();
  renderYou();
  toast(t('postUpdated'));
});

document.getElementById('deletePostBtn')?.addEventListener('click', () => {
  if (!editingPostId) return;
  const deletedId = editingPostId;
  if (window.paktFirebase?.deleteSharedPost) window.paktFirebase.deleteSharedPost(deletedId);
  state.posts = state.posts.filter((p) => p.id !== deletedId);
  editingPostId = null;
  closeSheet('editPostSheet');
  if (activeDetailPostId === deletedId) {
    activeDetailPostId = null;
    closeSheet('postDetailSheet');
  }
  save();
  renderHeader();
  renderFeed();
  renderYou();
  toast(t('postDeleted'));
});

/* Instagram-style Private Search (ZERO strangers shown before typing!) */
async function renderUserSearchResults(query = '') {
  const q = query.trim().toLowerCase().replace(/^@/, '');
  const box = document.getElementById('userSearchResults');
  const statusEl = document.getElementById('userSearchStatus');
  if (!box) return;

  if (q.length < 2) {
    if (statusEl) statusEl.style.display = 'none';
    box.innerHTML = `<p class="meta" style="padding:18px 8px;text-align:center">${state.lang === 'id' ? 'Ketik minimal 2 huruf nama atau @handle unik temanmu untuk mencari.' : 'Type at least 2 characters of a name or unique @handle to find friends.'}</p>`;
    return;
  }

  // Merge Firestore public profiles into state.members only when searching
  if (window.paktFirebase?.db) {
    if (statusEl) { statusEl.style.display = 'block'; statusEl.textContent = state.lang === 'id' ? 'Mencari…' : 'Searching…'; }
    try {
      const snap = await window.paktFirebase.db.collection('users_public').limit(60).get();
      snap.forEach((doc) => {
        const d = doc.data();
        const name = d.displayName || '';
        const handle = d.handle || '';
        if (!name || doc.id === window.paktFirebase?.auth?.currentUser?.uid) return;
        if (!state.members.some((m) => m.id === doc.id)) {
          state.members.push({
            id: doc.id,
            name,
            handle: handle || `@${name.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
            privacy: d.defaultPrivacy || 'public',
            following: false,
            avatar: d.avatar || { style: 'adventurer', seed: name, bg: '#EFECE4' },
          });
        }
      });
    } catch (err) {
      console.warn('[showd search] users_public lookup failed:', err?.code || err?.message || err);
    }
    if (statusEl) statusEl.style.display = 'none';
  }

  const list = state.members.filter((m) => {
    if (m.id === state.userId) return false;
    const nm = (m.name || '').toLowerCase();
    const hd = (m.handle || '').toLowerCase().replace(/^@/, '');
    return nm.includes(q) || hd.includes(q);
  });

  box.innerHTML = list.length
    ? list
        .map((m) => `<div class="sheet-item">
          <div class="sheet-item-left" data-open-profile="${m.id}" style="cursor:pointer">
            <div class="av-sm">${avatarWithWorkload(m)}</div>
            <div>
              <div class="entry-name">${esc(m.name)}</div>
              <div class="entry-meta">${esc(m.handle)}</div>
            </div>
          </div>
          <button class="follow-btn ${m.following || m.requested ? 'on' : ''}" data-follow="${m.id}" type="button">${m.following ? t('followingBtn') : m.requested ? (state.lang === 'id' ? 'Diminta' : 'Requested') : t('follow')}</button>
        </div>`)
        .join('')
    : `<p class="meta" style="padding:12px 4px;text-align:center">${t('noUsersFound')}</p>`;
}

document.getElementById('profileHandleTop')?.addEventListener('click', async () => {
  const h = getMe().handle || '@showd';
  try { await navigator.clipboard.writeText(h); } catch {}
  toast(state.lang === 'id' ? `ID unik ${h} disalin!` : `Copied unique ID ${h}!`);
});

document.getElementById('replayTipsBtn')?.addEventListener('click', () => {
  try {
    localStorage.removeItem(TIPS_STORAGE_KEY);
    localStorage.removeItem(TOUR_STORAGE_KEY);
  } catch {}
  closeSheet('settingsHubSheet');
  renderSectionTip(state.activeTab || 'feed');
  startGuidedTour(0);
});

document.getElementById('findContactsBtn')?.addEventListener('click', async () => {
  const me = getMe();
  // Contact Picker API (works on Chrome Android; Safari iOS blocks silent contact access for privacy)
  if ('contacts' in navigator && 'select' in navigator.contacts) {
    try {
      const picked = await navigator.contacts.select(['name', 'email'], { multiple: true });
      const terms = picked.flatMap((c) => [...(c.name || []), ...(c.email || [])]).filter(Boolean);
      if (terms.length) {
        const first = String(terms[0]).split('@')[0];
        const inp = document.getElementById('userSearchInput');
        if (inp) inp.value = first;
        renderUserSearchResults(first);
        return;
      }
    } catch {}
  }
  const msg = state.lang === 'id'
    ? `Add aku di showd.! ID unikku: ${me.handle || '@showd'}\nhttps://showdapp.vercel.app/`
    : `Add me on showd.! My unique ID: ${me.handle || '@showd'}\nhttps://showdapp.vercel.app/`;
  if (navigator.share) {
    try { await navigator.share({ title: 'showd.', text: msg }); return; } catch {}
  }
  try { await navigator.clipboard.writeText(msg); } catch {}
  toast(state.lang === 'id' ? 'Link & @handle disalin — kirim ke teman!' : 'ID & link copied — share with friends!');
});

document.getElementById('openSearchUsersBtn')?.addEventListener('click', () => {
  document.getElementById('searchUsersSheet').classList.add('open');
  document.getElementById('userSearchInput').value = '';
  renderUserSearchResults('');
});

document.getElementById('userSearchInput')?.addEventListener('input', (e) => {
  renderUserSearchResults(e.target.value);
});

function renderInviteFriends(query = '') {
  const g = getGroup();
  const box = document.getElementById('inviteFriendsList');
  if (!box || !g) return;
  const q = query.trim().toLowerCase();
  const candidates = state.members.filter((m) => {
    if (m.id === state.userId) return false;
    if (q) return (m.name || '').toLowerCase().includes(q) || (m.handle || '').toLowerCase().includes(q);
    return true;
  });
  if (!candidates.length) {
    box.innerHTML = `<p class="meta" style="padding:6px 0">${t('noUsersFound')}</p>`;
    return;
  }
  box.innerHTML = candidates
    .map((m) => {
      const inGrp = g.memberIds.includes(m.id);
      return `<div class="sheet-item">
                <div class="sheet-item-left" data-open-profile="${m.id}" style="cursor:pointer">
                  <div class="av-sm">${avatarWithWorkload(m)}</div>
                  <div>
                    <div class="entry-name">${esc(m.name)}</div>
                    <div class="entry-meta">${esc(m.handle)}</div>
                  </div>
                </div>
                <button class="follow-btn ${inGrp ? 'on' : ''}" data-invite-member="${m.id}" type="button">${inGrp ? (state.lang === 'id' ? 'Di grup' : 'Added') : t('inviteBtn')}</button>
              </div>`;
    })
    .join('');
}

document.getElementById('inviteSearchInput')?.addEventListener('input', (e) => {
  renderInviteFriends(e.target.value);
});

document.addEventListener('click', (e) => {
  const inv = e.target.closest('[data-invite-member]');
  if (!inv) return;
  const g = getGroup();
  if (!g) return;
  const mid = inv.dataset.inviteMember;
  const member = getMember(mid);
  if (!g.memberIds.includes(mid)) {
    g.memberIds.push(mid);
    if (window.paktFirebase?.syncGroup) window.paktFirebase.syncGroup(g);
    if (window.paktFirebase?.sendNotif) {
      window.paktFirebase.sendNotif(mid, {
        type: 'follow',
        fromUid: window.paktFirebase.auth?.currentUser?.uid || '',
        fromName: getMe().name || 'Someone',
        text: `invited you to group "${g.name}" (${g.course}).`,
      });
    }
    toast(`${member.name} ${state.lang === 'id' ? 'diundang ke grup!' : 'added to group!'}`);
  } else {
    g.memberIds = g.memberIds.filter((id) => id !== mid);
    if (window.paktFirebase?.syncGroup) window.paktFirebase.syncGroup(g);
  }
  save();
  renderGroups();
  renderInviteFriends();
});

document.getElementById('openInviteBtn').addEventListener('click', async () => {
  const g = getGroup();
  if (!g) return toast(state.lang === 'id' ? 'Buat grup dulu ya!' : 'Create a group first');
  if (window.paktFirebase?.syncGroup) window.paktFirebase.syncGroup(g);
  document.getElementById('inviteUrlText').textContent = state.lang === 'id' ? 'Membuat link undangan…' : 'Creating invite link…';
  document.getElementById('inviteSheet').classList.add('open');
  renderInviteFriends();
  const token = window.paktFirebase?.createGroupInvite ? await window.paktFirebase.createGroupInvite(g) : '';
  const url = token
    ? `${window.location.origin}/?invite=${encodeURIComponent(token)}`
    : `${window.location.origin}/?invite=`;
  document.getElementById('inviteUrlText').textContent = token ? url : (state.lang === 'id' ? 'Gagal membuat link (pastikan kamu owner grup)' : 'Could not create invite (owner only)');
  const msg = state.lang === 'id'
    ? `Yuk gabung grup "${g.name}" (${g.course}) di showd. buat bagi tugas & cek progres bareng:\n${url}`
    : `Join our "${g.name}" (${g.course}) group on showd. to split tasks & track progress:\n${url}`;
  document.getElementById('shareWaBtn').href = token ? `https://wa.me/?text=${encodeURIComponent(msg)}` : '#';
});

document.getElementById('copyInviteBtn').addEventListener('click', async () => {
  const url = document.getElementById('inviteUrlText').textContent;
  try { await navigator.clipboard.writeText(url); } catch {}
  toast(t('copiedToast'));
});

document.getElementById('exportGroupIcsBtn')?.addEventListener('click', () => {
  const g = getGroup();
  exportIcs(`${g.name} due`, `${g.due}T17:00`, g.course);
});
function openNotifSheet() {
  const body = document.getElementById('notifBody');
  if (!state.notifications.length) {
    body.innerHTML = `<p class="meta" style="padding:10px 0">${state.lang === 'id' ? 'Belum ada notifikasi.' : 'No notifications yet.'}</p>`;
    return document.getElementById('notifSheet').classList.add('open');
  }
  const badgeCfg = {
    like: { cls: 'nb-like', sym: '♥' },
    comment: { cls: 'nb-comment', sym: '•' },
    repost: { cls: 'nb-repost', sym: '↻' },
    follow: { cls: 'nb-follow', sym: '+' },
    follow_accepted: { cls: 'nb-repost', sym: '✓' },
    follow_request: { cls: 'nb-req', sym: '?' },
    reminder: { cls: 'nb-like', sym: '!' },
  };
  body.innerHTML = state.notifications
    .map((n) => {
      const sender = n.fromUid ? state.members.find((m) => m.id === n.fromUid) : null;
      const b = badgeCfg[n.type] || { cls: 'nb-follow', sym: '·' };
      const avHtml = sender
        ? `<div class="notif-av-wrap"><div class="av-sm">${avatarWithWorkload(sender)}</div><span class="notif-badge ${b.cls}">${b.sym}</span></div>`
        : `<div class="notif-av-wrap"><div class="av-sm" style="display:grid;place-items:center;font-weight:800;background:var(--accent-bg);color:var(--accent)">p.</div><span class="notif-badge ${b.cls}">${b.sym}</span></div>`;
      const labelName = n.fromName || sender?.name || '';
      const bodyText = labelName && !(n.text || '').startsWith(labelName)
        ? `<strong>${esc(labelName)}</strong> ${esc(n.text || '')}`
        : esc(n.text || '');
      const actions = n.type === 'follow_request' && !n.resolved
        ? `<div class="notif-actions">
             <button class="solid-btn" data-accept-req="${n.id}" data-from-uid="${esc(n.fromUid || '')}" type="button">${state.lang === 'id' ? 'Terima' : 'Accept'}</button>
             <button class="ghost-btn" data-decline-req="${n.id}" type="button">${state.lang === 'id' ? 'Tolak' : 'Decline'}</button>
           </div>`
        : '';
      return `<div class="notif-row">
                <div class="notif-top" ${sender ? `data-open-profile="${esc(sender.id)}"` : ''}>
                  ${avHtml}
                  <div class="notif-copy">${bodyText}</div>
                  <div class="notif-time">${esc(n.time || 'Now')}</div>
                </div>
                ${actions}
              </div>`;
    })
    .join('');
  document.getElementById('notifSheet').classList.add('open');
}

document.getElementById('notifBtn').addEventListener('click', openNotifSheet);

document.getElementById('spinGoBtn').addEventListener('click', () => {
  if (spinning) return;
  const g = getGroup();
  const taskId = document.getElementById('spinTaskSelect').value;
  if (!taskId || !g.tasks.length) {
    return toast(state.lang === 'id' ? 'Tambah tugas dulu ya!' : 'Add a task first');
  }
  spinning = true;
  const idx = Math.floor(Math.random() * g.memberIds.length);
  const slice = 360 / g.memberIds.length;
  wheelAngle = Math.ceil(wheelAngle / 360) * 360 + 1800 + (360 - (idx * slice + slice / 2));
  document.getElementById('spinCanvas').style.transform = `rotate(${wheelAngle}deg)`;
  setTimeout(() => {
    const winner = getMember(g.memberIds[idx]);
    const task = g.tasks.find((x) => x.id === taskId);
    if (task) { task.ownerId = winner.id; if (task.status === 'todo') task.status = 'doing'; }
    document.getElementById('spinResult').innerHTML = `<strong>${esc(winner.name)}</strong> → ${esc(task.title)}`;
    spinning = false;
    save();
    renderGroups();
  }, 3250);
});

document.getElementById('autoRescheduleBtn')?.addEventListener('click', () => {
  const todayIso = localDateIso();
  const startMs = new Date(`${todayIso}T12:00:00`).getTime();
  let moved = 0;
  activeGroupsList().forEach((g) => {
    const overdue = (g.tasks || []).filter((tk) => tk.status !== 'done' && tk.due && String(tk.due).slice(0, 10) < todayIso);
    if (!overdue.length) return;
    const rawEndMs = g.due ? new Date(`${String(g.due).slice(0, 10)}T12:00:00`).getTime() : startMs + 7 * 86400000;
    const endMs = rawEndMs - startMs >= 2 * 86400000 ? rawEndMs - 86400000 : Math.max(startMs, rawEndMs);
    const spread = (idx, count) => {
      if (count <= 1 || endMs <= startMs) return localDateIso(new Date(endMs));
      return localDateIso(new Date(startMs + Math.round(((endMs - startMs) * idx) / (count - 1))));
    };
    overdue.forEach((tk, i) => {
      const nextDue = spread(i, overdue.length);
      tk.due = `${nextDue}T18:00`;
      if (Array.isArray(tk.subtasks)) tk.subtasks.forEach((s) => { if (!s.done) s.due = nextDue; });
      moved += 1;
    });
    if (window.paktFirebase?.syncGroup) window.paktFirebase.syncGroup(g);
  });
  if (!moved) return toast(state.lang === 'id' ? 'Semua jadwal masih aman!' : 'Everything is already on track!');
  save();
  renderGroups();
  renderTasks();
  toast(state.lang === 'id' ? `${moved} tugas berhasil dijadwal ulang sebelum H-1!` : `Rescheduled ${moved} task${moved > 1 ? 's' : ''} before deadline!`);
});

document.getElementById('newGroupForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = document.getElementById('ngName').value.trim();
  const course = document.getElementById('ngCourse').value.trim();
  const due = document.getElementById('ngDue').value;
  const targetSize = Math.max(1, Math.min(12, Number(document.getElementById('ngSize')?.value) || 3));
  const newG = { id: `g_${Date.now()}`, name, course, due, targetSize, memberIds: [state.userId], tasks: [] };
  state.groups.push(newG);
  state.activeGroupId = newG.id;
  if (window.paktFirebase?.syncGroup) window.paktFirebase.syncGroup(newG);
  e.target.reset();
  const szEl = document.getElementById('ngSize');
  if (szEl) szEl.value = '3';
  closeSheet('newGroupSheet');
  save();
  renderAll();
  switchTab('groups');
  toast(t('groupCreated'));
  // Open Invite sheet immediately so user gets live link, WhatsApp share & Followers list!
  setTimeout(() => document.getElementById('openInviteBtn')?.click(), 260);
});

document.addEventListener('submit', (e) => {
  const form = e.target.closest('[data-add-sub-form]');
  if (!form) return;
  e.preventDefault();
  const tid = form.dataset.addSubForm;
  const inp = form.querySelector('input');
  const title = inp?.value.trim();
  if (!title) return;
  const g = getGroup();
  const task = g?.tasks.find((x) => x.id === tid);
  if (task) {
    if (!task.subtasks) task.subtasks = [];
    task.subtasks.push({ id: `st_${Date.now()}`, title, done: false });
    if (window.paktFirebase?.syncGroup) window.paktFirebase.syncGroup(g);
    save();
    renderGroups();
  }
});

document.getElementById('addGroupTaskForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const inp = document.getElementById('newGroupTaskInput');
  const title = inp.value.trim();
  const g = getGroup();
  if (!title || !g) return toast(state.lang === 'id' ? 'Buat grup dulu ya!' : 'Create a group first');
  g.tasks.push({ id: `gt_${Date.now()}`, title, ownerId: null, status: 'todo', due: `${g.due}T18:00` });
  inp.value = '';
  save();
  renderGroups();
});

document.getElementById('addPersonalTaskForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const inp = document.getElementById('newPersonalTaskInput');
  const dt = document.getElementById('newPersonalDueInput');
  const title = inp.value.trim();
  const due = dt.value || '';
  if (!title) return;
  state.personalTasks.unshift({ id: `pt_${Date.now()}`, title, done: false, due });
  inp.value = '';
  dt.value = '';
  save();
  renderTasks();
  if (due && window.paktFirebase?.getGcalToken?.()) {
    const res = await window.paktFirebase.pushEventToGCal({ title, due, description: 'Personal task from showd.' });
    if (res?.ok) toast(state.lang === 'id' ? 'Masuk ke Google Calendar!' : 'Added to Google Calendar!');
  }
});

function exportAllDeadlinesIcs() {
  const events = [];
  const fmt = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const clean = (s) => String(s || '').replace(/\r?\n/g, ' ').replace(/,/g, '\\,').replace(/;/g, '\\;');
  const addEv = (title, due, desc) => {
    if (!due) return;
    const start = new Date(due);
    if (Number.isNaN(start.getTime())) return;
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    events.push([
      'BEGIN:VEVENT',
      `UID:pakt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@pakt`,
      `DTSTAMP:${fmt(new Date())}`,
      `DTSTART:${fmt(start)}`,
      `DTEND:${fmt(end)}`,
      `SUMMARY:${clean(title)}`,
      `DESCRIPTION:${clean(desc)}`,
      'END:VEVENT',
    ].join('\r\n'));
  };

  activeGroupsList().forEach((g) => {
    (g.tasks || []).forEach((tk) => {
      if (tk.status !== 'done' && (isMyTaskOwner(tk.ownerId) || !tk.ownerId)) {
        addEv(`[${g.name}] ${tk.title}`, tk.due || (g.due ? `${g.due}T18:00` : ''), tk.note || `Group ${g.course}`);
      }
    });
  });
  state.personalTasks.forEach((tk) => {
    if (!tk.done && tk.due) addEv(tk.title, tk.due, 'Personal task from showd.');
  });

  if (!events.length) {
    return toast(state.lang === 'id' ? 'Belum ada tugas ber-deadline untuk di-export' : 'No dated tasks to export yet');
  }
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//showd.//Student Planner//EN',
    'CALSCALE:GREGORIAN',
    ...events,
    'END:VCALENDAR',
  ].join('\r\n');
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'pakt-deadlines.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  toast(state.lang === 'id' ? `${events.length} deadline siap dibuka di Kalender!` : `Exported ${events.length} deadlines to Calendar!`);
}

document.getElementById('exportAllIcsBtn')?.addEventListener('click', exportAllDeadlinesIcs);
document.getElementById('settingsExportIcsBtn')?.addEventListener('click', exportAllDeadlinesIcs);

document.getElementById('connectGcalBtn')?.addEventListener('click', async () => {
  if (!window.paktFirebase) return;
  if (window.paktFirebase.getGcalToken?.()) {
    window.paktFirebase.disconnectGoogleCalendar();
  } else {
    await window.paktFirebase.connectGoogleCalendar();
  }
});

document.getElementById('gcalSyncAllBtn')?.addEventListener('click', async () => {
  if (!window.paktFirebase?.getGcalToken?.()) return;
  const items = [];
  activeGroupsList().forEach((g) => {
    (g.tasks || []).forEach((tk) => {
      if (isMyTaskOwner(tk.ownerId) && tk.status !== 'done' && tk.due) {
        items.push({ title: `[${g.name}] ${tk.title}`, due: tk.due, description: tk.note || `Group ${g.course}` });
      }
    });
  });
  state.personalTasks.forEach((tk) => {
    if (!tk.done && tk.due) items.push({ title: tk.title, due: tk.due, description: 'Personal task from showd.' });
  });
  if (!items.length) {
    return toast(state.lang === 'id' ? 'Belum ada tugas ber-deadline untuk disinkron' : 'No dated tasks to sync yet');
  }
  toast(state.lang === 'id' ? `Menyinkronkan ${items.length} deadline…` : `Syncing ${items.length} deadlines…`);
  let okCount = 0;
  let lastErr = '';
  for (const it of items) {
    const r = await window.paktFirebase.pushEventToGCal(it);
    if (r?.ok) okCount++;
    else lastErr = r?.reason || '';
  }
  if (okCount > 0) {
    toast(state.lang === 'id' ? `${okCount} deadline masuk ke Google Calendar!` : `${okCount} deadlines synced to Google Calendar!`);
  } else {
    toast(state.lang === 'id'
      ? `Aktifkan Google Calendar API di Google Cloud (${lastErr.slice(0, 60)})`
      : `Enable Google Calendar API in Google Cloud (${lastErr.slice(0, 60)})`);
  }
});

document.getElementById('charNameInput').addEventListener('input', (e) => {
  getMe().name = e.target.value.trim() || 'Raka';
  document.getElementById('profileName').textContent = getMe().name;
  save();
  renderFeed();
  renderGroups();
});

function updateDualGuide() {
  const v = document.getElementById('camVideo');
  const guide = document.getElementById('camSplitGuide');
  const firstHalf = document.getElementById('camFirstHalf');
  const sgL = document.getElementById('sgLeft');
  const sgR = document.getElementById('sgRight');
  if (!v || !guide) return;
  const isLive = !v.hidden && camStream;
  if (!isLive || !dualCamMode) {
    v.classList.remove('half-left', 'half-right');
    guide.hidden = true;
    if (firstHalf) firstHalf.hidden = true;
    return;
  }
  const showingSelfie = camFacing === 'user';
  v.classList.toggle('half-left', showingSelfie);
  v.classList.toggle('half-right', !showingSelfie);
  guide.hidden = false;
  if (sgL && sgR) {
    sgL.textContent = state.lang === 'id' ? 'Depan' : 'Front';
    sgR.textContent = state.lang === 'id' ? 'Belakang' : 'Back';
    sgL.classList.toggle('is-dim', !showingSelfie && (!firstHalf || firstHalf.hidden));
    sgR.classList.toggle('is-dim', showingSelfie && (!firstHalf || firstHalf.hidden));
  }
}

document.getElementById('openCamBtn').addEventListener('click', () => startPostCamera(camFacing));
document.getElementById('camFlipBtn').addEventListener('click', async () => {
  await startPostCamera(camFacing === 'environment' ? 'user' : 'environment');
  updateDualGuide();
});
document.getElementById('camDualBtn').addEventListener('click', (e) => {
  dualCamMode = !dualCamMode;
  e.currentTarget.classList.toggle('active', dualCamMode);
  updateDualGuide();
  toast(dualCamMode ? 'Dual Cam ON (1:1 Split)' : 'Single Cam');
});

function captureFrameCanvas(videoEl, mirror = false) {
  const c = document.createElement('canvas');
  c.width = videoEl.videoWidth || 640;
  c.height = videoEl.videoHeight || 480;
  const ctx = c.getContext('2d');
  if (mirror) { ctx.translate(c.width, 0); ctx.scale(-1, 1); }
  ctx.drawImage(videoEl, 0, 0, c.width, c.height);
  return c;
}

function drawCoverImage(ctx, src, dx, dy, dw, dh) {
  const sw = src.videoWidth || src.width || 640;
  const sh = src.videoHeight || src.height || 480;
  const srcRatio = sw / sh;
  const dstRatio = dw / dh;
  let sx = 0, sy = 0, cw = sw, ch = sh;
  if (srcRatio > dstRatio) {
    cw = sh * dstRatio;
    sx = (sw - cw) / 2;
  } else {
    ch = sw / dstRatio;
    sy = (sh - ch) / 2;
  }
  ctx.drawImage(src, sx, sy, cw, ch, dx, dy, dw, dh);
}

document.getElementById('shutterBtn').addEventListener('click', async () => {
  const v = document.getElementById('camVideo');
  const mainFrame = captureFrameCanvas(v, camFacing === 'user');
  const prev = document.getElementById('camPreview');

  if (!dualCamMode) {
    const sq = document.createElement('canvas');
    sq.width = 900;
    sq.height = 900;
    drawCoverImage(sq.getContext('2d'), mainFrame, 0, 0, 900, 900);
    capturedImg = sq.toDataURL('image/jpeg', 0.84);
    stopCam();
    prev.src = capturedImg;
    prev.hidden = false;
    document.getElementById('retakeBtn').hidden = false;
    return;
  }

  // Snapchat-style 1:1 Side-by-Side Dual Cam:
  // Freeze first shot in its exact 1:2 half, auto-flip to opposite half live, then merge 900x900!
  const cd = document.getElementById('camCountdown');
  const firstHalfEl = document.getElementById('camFirstHalf');
  const guideEl = document.getElementById('camSplitGuide');
  const firstFacing = camFacing;
  const nextFacing = firstFacing === 'environment' ? 'user' : 'environment';

  if (firstHalfEl) {
    const halfCanvas = document.createElement('canvas');
    halfCanvas.width = 450;
    halfCanvas.height = 900;
    drawCoverImage(halfCanvas.getContext('2d'), mainFrame, 0, 0, 450, 900);
    firstHalfEl.src = halfCanvas.toDataURL('image/jpeg', 0.85);
    firstHalfEl.classList.toggle('left', firstFacing === 'user');
    firstHalfEl.classList.toggle('right', firstFacing !== 'user');
    firstHalfEl.hidden = false;
  }

  cd.textContent = nextFacing === 'user'
    ? (state.lang === 'id' ? 'Kamera depan 1.2d…' : 'Front cam in 1.2s…')
    : (state.lang === 'id' ? 'Kamera belakang 1.2d…' : 'Back cam in 1.2s…');
  cd.hidden = false;
  const ok = await startPostCamera(nextFacing);
  if (!ok) {
    cd.hidden = true;
    if (firstHalfEl) firstHalfEl.hidden = true;
    if (guideEl) guideEl.hidden = true;
    const sq = document.createElement('canvas');
    sq.width = 900;
    sq.height = 900;
    drawCoverImage(sq.getContext('2d'), mainFrame, 0, 0, 900, 900);
    capturedImg = sq.toDataURL('image/jpeg', 0.84);
    stopCam();
    prev.src = capturedImg;
    prev.hidden = false;
    document.getElementById('retakeBtn').hidden = false;
    return;
  }
  await new Promise((r) => setTimeout(r, 1200));
  const secondFrame = captureFrameCanvas(document.getElementById('camVideo'), nextFacing === 'user');
  const selfieFrame = firstFacing === 'user' ? mainFrame : secondFrame;
  const backFrame = firstFacing === 'environment' ? mainFrame : secondFrame;

  const out = document.createElement('canvas');
  out.width = 900;
  out.height = 900;
  const octx = out.getContext('2d');
  drawCoverImage(octx, selfieFrame, 0, 0, 450, 900);
  drawCoverImage(octx, backFrame, 450, 0, 450, 900);
  octx.fillStyle = 'rgba(255,255,255,0.22)';
  octx.fillRect(449, 0, 2, 900);

  capturedImg = out.toDataURL('image/jpeg', 0.84);
  if (firstHalfEl) firstHalfEl.hidden = true;
  if (guideEl) guideEl.hidden = true;
  cd.hidden = true;
  stopCam();
  prev.src = capturedImg;
  prev.hidden = false;
  document.getElementById('retakeBtn').hidden = false;
});

document.getElementById('fileInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    stopCam();
    capturedImg = reader.result;
    const prev = document.getElementById('camPreview');
    prev.src = capturedImg;
    prev.hidden = false;
    document.getElementById('camEmpty').hidden = true;
    document.getElementById('retakeBtn').hidden = false;
  };
  reader.readAsDataURL(file);
});

document.getElementById('camPreview')?.addEventListener('click', (e) => {
  if (!e.currentTarget.src) return;
  document.getElementById('photoZoomImg').src = e.currentTarget.src;
  document.getElementById('photoZoomOverlay').classList.add('open');
});
document.getElementById('photoZoomOverlay')?.addEventListener('click', () => {
  document.getElementById('photoZoomOverlay').classList.remove('open');
});

document.getElementById('retakeBtn').addEventListener('click', resetCam);

document.getElementById('postForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const [groupKey, taskTitle] = document.getElementById('postTaskSelect').value.split('::');
  const caption = document.getElementById('postNote').value.trim();
  const link = document.getElementById('postLink').value.trim();
  if (!caption) return;

  const songId = document.getElementById('postSongSelect').value;
  const customSpotify = document.getElementById('postSpotifyUrl').value.trim();
  let songObj = null;
  if (window.__selectedMusicTrack && window.__selectedMusicTrack.title) {
    songObj = { ...window.__selectedMusicTrack };
  } else if (customSpotify) {
    songObj = { title: 'Spotify Track', artist: 'Open in Spotify', url: customSpotify };
  } else if (songId) {
    songObj = CURATED_SONGS.find((s) => s.id === songId) || null;
  }
  const nowMs = Date.now();
  const nowDate = new Date(nowMs);
  const nowMonth = nowDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  const nowClock = nowDate.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });

  const newPost = {
    id: `p_${nowMs}`,
    authorId: state.userId,
    groupId: groupKey === 'p' ? null : groupKey,
    taskTitle,
    caption,
    imageData: capturedImg,
    link,
    createdAtMs: nowMs,
    timeLabel: nowClock,
    month: nowMonth,
    visibility: selectedPostPrivacy,
    song: songObj,
    taggedIds: [...selectedTagIds],
    likes: 0,
    liked: false,
    reposts: 0,
    reposted: false,
    comments: [],
  };
  state.posts.unshift(newPost);
  if (window.paktFirebase?.publishPost) window.paktFirebase.publishPost(newPost, getMe());

  if (groupKey === 'p') {
    const pt = state.personalTasks.find((x) => x.title === taskTitle);
    if (pt) pt.done = true;
  } else {
    const g = state.groups.find((x) => x.id === groupKey);
    const gt = g?.tasks.find((x) => x.title === taskTitle);
    if (gt) gt.status = 'done';
  }

  if (!state.postedToday) { state.postedToday = true; state.streak += 1; }
  e.target.reset();
  closeSheet('postSheet');
  save();
  renderAll();
  switchTab('feed');
  triggerCelebrate(t('pikoPostTitle'), t('pikoPostSub'));
});

document.getElementById('closeCelebrateBtn').addEventListener('click', () => {
  document.getElementById('celebrateOverlay').classList.remove('open');
});
document.getElementById('celebrateOverlay').addEventListener('click', (e) => {
  if (e.target.id === 'celebrateOverlay') e.target.classList.remove('open');
});

document.getElementById('reminderTimeInput').addEventListener('change', (e) => {
  state.reminderTime = e.target.value;
  save();
  updateNotifMeta();
});

document.getElementById('enableNotifBtn').addEventListener('click', async () => {
  if (!('Notification' in window)) return;
  const p = await Notification.requestPermission();
  updateNotifMeta();
  if (p === 'granted') {
    new Notification('showd.', { body: `Daily nudge set for ${state.reminderTime}` });
  }
});

document.getElementById('resetBtn').addEventListener('click', () => {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem('pakt_perms_asked_v1');
    localStorage.removeItem(TIPS_STORAGE_KEY);
    localStorage.removeItem(TOUR_STORAGE_KEY);
    localStorage.removeItem('pakt_cam_allowed');
  } catch {}
  window.paktFirebase?.auth?.signOut?.().catch(() => {});
  state = clone(DEFAULT_STATE);
  renderAll();
  toast(t('resetToast'));
});

/* Auth, Onboarding & Account Settings Events (handled securely by firebase-app.js!) */
document.getElementById('loginGoogleBtn')?.addEventListener('click', () => {
  if (!window.paktFirebase?.auth) toast(state.lang === 'id' ? 'Menghubungkan ke Firebase…' : 'Connecting to Firebase…');
});
document.getElementById('authEmailForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!window.paktFirebase?.auth) toast(state.lang === 'id' ? 'Menghubungkan ke Firebase…' : 'Connecting to Firebase…');
});
document.getElementById('obLangBtn').addEventListener('click', () => {
  state.lang = state.lang === 'en' ? 'id' : 'en';
  save();
  applyI18n();
  renderOnboarding();
});
document.getElementById('obNextBtn').addEventListener('click', () => {
  document.getElementById('obStep1').classList.remove('active');
  document.getElementById('obStep2').classList.add('active');
  document.getElementById('obDot1').classList.remove('active');
  document.getElementById('obDot2').classList.add('active');
  document.getElementById('obBackBtn').style.visibility = 'visible';
  renderOnboarding();
});
document.getElementById('obBackBtn').addEventListener('click', () => {
  document.getElementById('obStep2').classList.remove('active');
  document.getElementById('obStep1').classList.add('active');
  document.getElementById('obDot2').classList.remove('active');
  document.getElementById('obDot1').classList.add('active');
  document.getElementById('obBackBtn').style.visibility = 'hidden';
});
document.getElementById('obOpenFullStudioBtn').addEventListener('click', () => {
  renderYou();
  document.getElementById('charSheet').classList.add('open');
});
document.getElementById('obGlassesBtn').addEventListener('click', () => {
  getMe().avatar.glasses = !getMe().avatar.glasses;
  getMe().avatar.useRealPhoto = false;
  save();
  renderOnboarding();
  renderYou();
});
document.getElementById('obNewLookBtn').addEventListener('click', () => {
  getMe().avatar.seed = `pakt_${Math.random().toString(36).slice(2, 8)}`;
  getMe().avatar.useRealPhoto = false;
  save();
  renderOnboarding();
  renderYou();
});
document.getElementById('obRealPhotoBtn').addEventListener('click', () => {
  getMe().avatar.useRealPhoto = !getMe().avatar.useRealPhoto;
  save();
  renderOnboarding();
  renderYou();
});
document.getElementById('obNameInput').addEventListener('input', (e) => {
  const val = e.target.value;
  getMe().name = val;
  const hInp = document.getElementById('obHandleInput');
  if (!hInp || !hInp.dataset.touched) {
    const clean = val.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    getMe().handle = clean ? `@${clean}` : '@me';
    if (hInp) hInp.value = getMe().handle;
  }
  save();
});
document.getElementById('obHandleInput')?.addEventListener('input', (e) => {
  e.target.dataset.touched = '1';
  let raw = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (raw.length > 20) raw = raw.slice(0, 20);
  const formatted = raw ? `@${raw}` : '@';
  if (e.target.value !== formatted) e.target.value = formatted;
  getMe().handle = formatted;
  save();
});
document.getElementById('obFinishBtn').addEventListener('click', () => {
  const trimmed = (document.getElementById('obNameInput').value || '').trim();
  if (!trimmed) {
    document.getElementById('obNameInput').focus();
    return toast(state.lang === 'id' ? 'Isi namamu dulu ya!' : 'Enter your name first');
  }
  const hRaw = (document.getElementById('obHandleInput')?.value || '').replace(/[^a-zA-Z0-9_]/g, '').toLowerCase();
  getMe().name = trimmed;
  getMe().handle = `@${hRaw || trimmed.toLowerCase().replace(/[^a-z0-9_]/g, '') || 'me'}`;
  state.onboarded = true;
  const focusTabMap = { groups: 'groups', study: 'feed', exams: 'tasks', side: 'feed' };
  state.activeTab = focusTabMap[state.focus] || 'feed';
  save();
  renderAll();
  setTimeout(maybeShowPermissionsPrompt, 450);
});

async function requestCameraPermissionOnly() {
  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast(state.lang === 'id' ? 'Browser tidak mendukung kamera' : 'Camera not supported in this browser');
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    stream.getTracks().forEach((tr) => tr.stop());
    try { localStorage.setItem('pakt_cam_allowed', '1'); } catch {}
    updatePermissionLabels();
    toast(state.lang === 'id' ? 'Izin kamera aktif!' : 'Camera allowed!');
  } catch {
    toast(state.lang === 'id' ? 'Izin kamera ditolak di browser/HP' : 'Camera permission denied');
  }
}

function updatePermissionLabels() {
  const camOk = localStorage.getItem('pakt_cam_allowed') === '1';
  const gcOk = Boolean(window.paktFirebase?.getGcalToken?.());
  const c1 = document.getElementById('settingsCamMeta');
  const c2 = document.getElementById('permCamMeta');
  const g1 = document.getElementById('settingsGcalMeta');
  const g2 = document.getElementById('permGcalMeta');
  const sSync = document.getElementById('settingsGcalSyncBtn');
  if (c1) c1.textContent = camOk ? (state.lang === 'id' ? 'Diizinkan ✓' : 'Allowed ✓') : (state.lang === 'id' ? 'Izinkan ›' : 'Allow ›');
  if (c2) c2.textContent = camOk ? (state.lang === 'id' ? 'Diizinkan ✓' : 'Allowed ✓') : (state.lang === 'id' ? 'Izinkan ›' : 'Allow ›');
  if (g1) g1.textContent = gcOk ? (state.lang === 'id' ? 'Terhubung ✓' : 'Connected ✓') : (state.lang === 'id' ? 'Sambungkan ›' : 'Connect ›');
  if (g2) g2.textContent = gcOk ? (state.lang === 'id' ? 'Terhubung ✓' : 'Connected ✓') : (state.lang === 'id' ? 'Sambungkan ›' : 'Connect ›');
  if (sSync) sSync.style.display = gcOk ? '' : 'none';
}

function maybeShowPermissionsPrompt() {
  try {
    if (localStorage.getItem('pakt_perms_asked_v1') === '1') return;
    localStorage.setItem('pakt_perms_asked_v1', '1');
  } catch { return; }
  const sheet = document.getElementById('permissionsSheet');
  if (!sheet) return;
  const titleEl = document.getElementById('permSheetTitle');
  const subEl = document.getElementById('permSheetSub');
  const doneEl = document.getElementById('permDoneBtn');
  if (titleEl) titleEl.textContent = state.lang === 'id' ? 'Izin cepat' : 'Quick setup';
  if (subEl) subEl.textContent = state.lang === 'id'
    ? 'Izinkan kamera & Google Calendar sekarang supaya check-in dan deadline jalan otomatis. Bisa diubah kapan aja di Settings.'
    : 'Allow camera & Google Calendar now so check-ins and deadlines work automatically. You can always change these in Settings.';
  if (doneEl) doneEl.textContent = state.lang === 'id' ? 'Lanjut ke showd.' : 'Continue to showd.';
  updatePermissionLabels();
  sheet.classList.add('open');
}

document.getElementById('settingsCamBtn')?.addEventListener('click', requestCameraPermissionOnly);
document.getElementById('permCamBtn')?.addEventListener('click', requestCameraPermissionOnly);
document.getElementById('settingsGcalBtn')?.addEventListener('click', async () => {
  if (!window.paktFirebase) return;
  if (window.paktFirebase.getGcalToken?.()) window.paktFirebase.disconnectGoogleCalendar();
  else await window.paktFirebase.connectGoogleCalendar();
  updatePermissionLabels();
});
document.getElementById('permGcalBtn')?.addEventListener('click', async () => {
  if (!window.paktFirebase) return;
  await window.paktFirebase.connectGoogleCalendar();
  updatePermissionLabels();
});
document.getElementById('settingsGcalSyncBtn')?.addEventListener('click', () => {
  document.getElementById('gcalSyncAllBtn')?.click();
});
document.getElementById('permDoneBtn')?.addEventListener('click', () => {
  document.getElementById('permissionsSheet')?.classList.remove('open');
  if (localStorage.getItem(TOUR_STORAGE_KEY) !== '1') {
    setTimeout(() => startGuidedTour(0), 260);
  }
});
document.getElementById('openSettingsBtn').addEventListener('click', () => {
  closeSheet('settingsHubSheet');
  document.getElementById('acctEmailDisplay').textContent = state.accountEmail || 'raka@campus.edu';
  document.getElementById('settingsSheet').classList.add('open');
});
document.getElementById('openSettingsHubBtn').addEventListener('click', () => {
  updatePermissionLabels();
  document.getElementById('settingsHubSheet').classList.add('open');
});
document.getElementById('openSettingsHubBtn2')?.addEventListener('click', () => {
  updatePermissionLabels();
  document.getElementById('settingsHubSheet').classList.add('open');
});
document.getElementById('charRandomizeBtn').addEventListener('click', () => {
  getMe().avatar.custom2D = null;
  getMe().avatar.useRealPhoto = false;
  getMe().avatar.seed = `pakt_${Math.random().toString(36).slice(2, 8)}`;
  save();
  renderOnboarding();
  renderYou();
  renderGroups();
  renderFeed();
});
document.getElementById('openSelfieCamBtn').addEventListener('click', async () => {
  if (!navigator.mediaDevices?.getUserMedia) return toast(t('camFallback'));
  try {
    selfieStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
    const vid = document.getElementById('selfieVideo');
    vid.srcObject = selfieStream;
    document.getElementById('selfieLiveWrap').style.display = 'block';
  } catch {
    toast(t('camFallback'));
  }
});

document.getElementById('snapSelfieBtn').addEventListener('click', async () => {
  const vid = document.getElementById('selfieVideo');
  const c = document.createElement('canvas');
  c.width = vid.videoWidth || 480;
  c.height = vid.videoHeight || 480;
  const ctx = c.getContext('2d');
  ctx.translate(c.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(vid, 0, 0, c.width, c.height);
  stopSelfieCam();
  const analyzed = await analyzeSelfieForTemplate(c.toDataURL('image/jpeg', 0.9));
  const av = getMe().avatar;
  av.rawPhoto = analyzed.rawPhoto;
  av.skinHex = analyzed.skinHex;
  av.hairHex = analyzed.hairHex;
  av.bg = analyzed.bgHex;
  av.useRealPhoto = false;
  av.style = 'adventurer';
  av.seed = `selfie_${Date.now().toString(36)}`;
  save();
  renderOnboarding();
  renderYou();
  renderGroups();
  renderFeed();
  toast(t('selfieCreated'));
});

document.getElementById('cancelSelfieBtn').addEventListener('click', stopSelfieCam);

document.getElementById('selfieAvatarInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    const analyzed = await analyzeSelfieForTemplate(reader.result);
    const av = getMe().avatar;
    av.rawPhoto = analyzed.rawPhoto;
    av.skinHex = analyzed.skinHex;
    av.hairHex = analyzed.hairHex;
    av.bg = analyzed.bgHex;
    av.useRealPhoto = false;
    av.style = 'adventurer';
    av.seed = `selfie_${Date.now().toString(36)}`;
    save();
    renderYou();
    renderGroups();
    renderFeed();
    toast(t('selfieCreated'));
  };
  reader.readAsDataURL(file);
});
document.getElementById('toggleGlassesBtn').addEventListener('click', () => {
  getMe().avatar.glasses = !getMe().avatar.glasses;
  getMe().avatar.useRealPhoto = false;
  save(); renderOnboarding(); renderYou(); renderGroups(); renderFeed();
});
document.getElementById('toggleHatBtn').addEventListener('click', () => {
  getMe().avatar.seed = `pakt_${Math.random().toString(36).slice(2, 8)}`;
  getMe().avatar.useRealPhoto = false;
  save(); renderOnboarding(); renderYou(); renderGroups(); renderFeed();
});
document.getElementById('useCleanPhotoBtn').addEventListener('click', () => {
  getMe().avatar.useRealPhoto = !getMe().avatar.useRealPhoto;
  save(); renderOnboarding(); renderYou(); renderGroups(); renderFeed();
});
document.getElementById('obRandomizeBtn').addEventListener('click', () => {
  getMe().avatar.seed = `pakt_${Math.random().toString(36).slice(2, 8)}`;
  save();
  renderOnboarding();
});
document.getElementById('connectSpotifyBtn')?.addEventListener('click', () => {
  if (!window.showdSpotify) return;
  if (window.showdSpotify.isConnected()) window.showdSpotify.disconnect();
  else window.showdSpotify.connect();
});

/* Subtle interactive 3D parallax tilt on avatar cards */
document.querySelectorAll('.avatar-studio-card').forEach((card) => {
  card.addEventListener('pointermove', (e) => {
    const r = card.getBoundingClientRect();
    const rx = ((e.clientY - r.top) / r.height - 0.5) * -14;
    const ry = ((e.clientX - r.left) / r.width - 0.5) * 14;
    card.style.transform = `perspective(520px) rotateX(${rx}deg) rotateY(${ry}deg) scale(1.03)`;
  });
  card.addEventListener('pointerleave', () => {
    card.style.transform = '';
  });
});

document.getElementById('openCharSheetBtn').addEventListener('click', () => {
  renderYou();
  document.getElementById('charSheet').classList.add('open');
});
document.getElementById('hubEditCharBtn').addEventListener('click', () => {
  closeSheet('settingsHubSheet');
  renderYou();
  document.getElementById('charSheet').classList.add('open');
});
document.getElementById('charBioInput').addEventListener('input', (e) => {
  state.bio = e.target.value;
  document.getElementById('profileBio').textContent = state.bio;
  save();
});
document.getElementById('commentForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const inp = document.getElementById('commentInput');
  const text = inp.value.trim();
  const post = state.posts.find((p) => p.id === activeCommentPostId);
  if (!text || !post) return;
  if (!post.comments) post.comments = [];
  const newComment = { id: `c_${Date.now()}`, authorId: state.userId, text, time: state.lang === 'id' ? 'Baru saja' : 'Now' };
  post.comments.push(newComment);
  if (window.paktFirebase?.addSharedComment) {
    window.paktFirebase.addSharedComment(post.id, newComment, post.authorId);
  }
  inp.value = '';
  save();
  renderCommentsSheet(activeCommentPostId);
  renderFeed();
});
document.getElementById('passwordForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const curPass = document.getElementById('curPass')?.value || '';
  const newPass = document.getElementById('newPass')?.value || '';
  const user = window.paktFirebase?.auth?.currentUser;
  if (!user || !user.email) {
    toast(state.lang === 'id' ? 'Silakan login dengan email terlebih dahulu' : 'Please sign in with email first');
    return;
  }
  const hasPasswordProvider = (user.providerData || []).some((p) => p.providerId === 'password');
  if (!hasPasswordProvider) {
    toast(state.lang === 'id' ? 'Akun Google tidak memakai password lokal' : 'Google accounts manage password in Google settings');
    return;
  }
  if (newPass.length < 8) {
    toast(state.lang === 'id' ? 'Password baru minimal 8 karakter' : 'New password must be at least 8 characters');
    return;
  }
  try {
    const cred = firebase.auth.EmailAuthProvider.credential(user.email, curPass);
    await user.reauthenticateWithCredential(cred);
    await user.updatePassword(newPass);
    e.target.reset();
    closeSheet('settingsSheet');
    toast(t('passUpdated'));
  } catch (err) {
    toast(err?.message || (state.lang === 'id' ? 'Gagal memperbarui password' : 'Could not update password'));
  }
});
document.getElementById('signOutBtn').addEventListener('click', () => {
  stopSongPreview();
  if (typeof window.stopSongPreviewReal === 'function') window.stopSongPreviewReal();
  stopCam();
  stopSelfieCam();
  closeSheet('settingsHubSheet');
  state.signedIn = false;
  save();
  syncScreens();
});

function playSplash(showAuthAfter = false) {
  const splash = document.getElementById('splashScreen');
  if (!splash) return;
  const mWrap = document.getElementById('splashMascot');
  if (mWrap) mWrap.innerHTML = pikoSVG('happy');
  clearTimeout(playSplash._t);
  splash.classList.remove('hide');
  splash.querySelectorAll('.splash-mascot,.sp-l,.splash-dot,.splash-cta').forEach((el) => {
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
  });
  if (showAuthAfter) {
    state.signedIn = false;
    save();
    syncScreens();
  }
  playSplash._t = setTimeout(() => {
    splash.classList.add('hide');
  }, 2600);
}

document.getElementById('splashScreen').addEventListener('click', () => {
  clearTimeout(playSplash._t);
  document.getElementById('splashScreen').classList.add('hide');
});

document.getElementById('replayIntroBtn').addEventListener('click', () => {
  closeSheet('settingsHubSheet');
  playSplash(true);
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const openOverlays = Array.from(document.querySelectorAll('.overlay.open'));
  const top = openOverlays[openOverlays.length - 1];
  if (top?.id) closeSheet(top.id);
});

renderAll();
playSplash(false);
