import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const CELEBRATION_EMOJI_GROUPS = [
  { label: 'Celebrations', emojis: ['🎉', '🎊', '🎂', '🥳', '🎈', '🎁', '🍰', '💐'] },
  { label: 'Appreciation', emojis: ['👏', '🙌', '🌟', '✨', '🔥', '🏆', '🚀', '💯'] },
  { label: 'Warmth & Smiles', emojis: ['❤️', '💙', '😊', '😄', '🤩', '👍', '🤝', '🙏'] },
];
import { 
  CheckCircle2, 
  Users, 
  AlertCircle, 
  ArrowRight, 
  Calendar, 
  Sparkles, 
  ChevronRight, 
  TrendingUp, 
  Award, 
  Coffee, 
  Check, 
  PartyPopper, 
  Cake, 
  Gift, 
  Heart, 
  Send, 
  UserPlus, 
  MessageSquare, 
  Smile,
  Megaphone,
  ShieldCheck,
  FileText,
  X,
  Eye,
  Download,
  ThumbsUp
} from 'lucide-react';
import { 
  currentUser, 
  newJoinees, 
  employeeCelebrations as initialCelebrations 
} from '../data/mockData';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { db, isFirebaseConfigured } from '../services/firebaseConfig';
import {
  collection,
  addDoc,
  onSnapshot,
  serverTimestamp,
  doc,
  setDoc,
  arrayUnion,
  arrayRemove,
  increment,
  deleteField,
} from 'firebase/firestore';

const POST_REACTION_EMOJIS = ['👍', '😊', '❤️', '👏', '💡', '💭'];

function getLocalTimeGreeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function getDeterministicPostId(item) {
  const empKey = String(item?.employeeId || item?.employeeName || item?.id || 'emp')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  const typeKey = String(item?.type || 'celebration')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  const yearMatch = String(item?.date || '').match(/\b(20\d{2})\b/);
  const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
  return `${empKey}_${typeKey}_${year}`;
}

function normalizeHomeBranch(val) {
  const s = String(val || '').trim().toLowerCase();
  if (!s) return '';
  if (s.includes('hyd') || s.includes('pe-hyd')) return 'hyderabad';
  if (s.includes('che') || s.includes('maa') || s.includes('pe-che')) return 'chennai';
  if (s.includes('mum') || s.includes('bom') || s.includes('pe-mum')) return 'mumbai';
  return s.replace(/\s+hub$/i, '').trim();
}

function formatHomeBranchLabel(norm) {
  if (norm === 'hyderabad') return 'Hyderabad';
  if (norm === 'chennai') return 'Chennai';
  if (norm === 'mumbai') return 'Mumbai';
  return norm ? norm.charAt(0).toUpperCase() + norm.slice(1) : 'Hyderabad';
}

function resolveBranchHrForPost(item, employeesList) {
  const list = Array.isArray(employeesList) ? employeesList : [];
  const celebrant = list.find(
    (e) =>
      (item.employeeId && (e.id === item.employeeId || e.employeeId === item.employeeId)) ||
      (item.employeeName && String(e.name || '').trim().toLowerCase() === String(item.employeeName || '').trim().toLowerCase())
  );
  const rawBranch = item.branch || celebrant?.branch || celebrant?.workLocation || 'Hyderabad';
  const branchNorm = normalizeHomeBranch(rawBranch) || 'hyderabad';
  const branchLabel = formatHomeBranchLabel(branchNorm);

  const branchHr = list.find((e) => {
    const tier = String(e.roleTier || e.systemRole || '').toLowerCase();
    const isBranchHr = tier === 'branch hr' || tier === 'branch_hr';
    if (!isBranchHr) return false;
    const empBranchNorm = normalizeHomeBranch(e.branch) || normalizeHomeBranch(e.workLocation);
    return empBranchNorm === branchNorm;
  });

  if (branchHr) {
    return {
      name: branchHr.name || `${branchLabel} HR`,
      avatar: branchHr.avatar || branchHr.personal?.profilePhoto || '',
      roleTag: `${branchLabel} HR`,
    };
  }

  const centralHr = list.find((e) => {
    const tier = String(e.roleTier || e.systemRole || '').toLowerCase();
    return tier === 'central hr' || tier === 'central_hr' || tier === 'hr admin';
  });

  if (centralHr) {
    return {
      name: centralHr.name || 'Central HR',
      avatar: centralHr.avatar || centralHr.personal?.profilePhoto || '',
      roleTag: 'Central HR',
    };
  }

  return {
    name: `${branchLabel} HR`,
    avatar: '',
    roleTag: 'Branch HR',
  };
}

function BranchHrAvatar({ hr, isNewJoinee, isBirthday }) {
  const [imgFailed, setImgFailed] = useState(false);
  const initials = String(hr?.name || 'HR')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  const ringClass = isNewJoinee
    ? 'ring-blue-400'
    : isBirthday
    ? 'ring-pink-400'
    : 'ring-purple-400';

  return (
    <div className="relative shrink-0">
      {hr?.avatar && !imgFailed ? (
        <img
          src={hr.avatar}
          alt={hr.name}
          onError={() => setImgFailed(true)}
          className={`h-14 w-14 rounded-2xl object-cover ring-2 ${ringClass} shadow-sm bg-slate-100`}
        />
      ) : (
        <div
          className={`h-14 w-14 rounded-2xl ring-2 ${ringClass} shadow-sm bg-brand-100 text-brand-700 font-bold text-sm flex items-center justify-center`}
        >
          {initials}
        </div>
      )}
      <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-white text-xs shadow-xs border border-slate-200">
        {isNewJoinee ? '👋' : isBirthday ? '🎂' : '🎖️'}
      </span>
    </div>
  );
}

export function Home() {
  const { currentUser: authUser, storeData, rawStoreData, hrmStore } = useAuth();
  const location = useLocation();
  const [accessDeniedMsg, setAccessDeniedMsg] = useState(() => location.state?.accessDenied || null);
  const activeUser = authUser || currentUser;
  const liveEmployeesList = rawStoreData?.employees || storeData?.employees || [];

  // Reactively map celebrations from unified storeData.employeeEngagementPosts
  const storePosts = storeData?.employeeEngagementPosts;
  const initialData = storePosts && storePosts.length > 0
    ? storePosts.map(p => ({
        id: p.id,
        type: p.type === 'welcome' ? 'new_joinee' : p.type,
        employeeId: p.employeeId,
        employeeName: p.employeeName,
        role: p.employeeRole,
        department: p.department || 'Prashanth Enterprises',
        branch: p.branch || p.workLocation || '',
        avatar: p.employeeAvatar,
        date: p.eventDate,
        badge: p.badgeText || (p.type === 'welcome' ? 'New Joiner' : p.type === 'birthday' ? 'Birthday' : 'Anniversary'),
        title: p.badgeTitle || (p.type === 'welcome' ? 'Welcome to Prashanth Enterprises!' : p.type === 'birthday' ? 'Happy Birthday!' : 'Happy Work Anniversary!'),
        subtitle: p.subtitle || (p.type === 'welcome' ? 'New Joiner' : p.type === 'birthday' ? 'Birthday Celebration' : 'Work Anniversary'),
        posterUrl: p.posterUrl,
        message: p.message || p.description || p.caption || '',
        likes: p.likesCount || (p.likes ? p.likes.length : 12),
        wishes: (p.wishes || []).map(w => ({
          id: w.id,
          from: w.senderName || w.from,
          role: w.senderRole || w.role,
          avatar: w.senderAvatar || w.avatar,
          message: w.text || w.message,
          time: w.createdAt ? 'Recently' : (w.time || 'Today'),
          likes: 1
        })),
        quickWishes: p.quickWishes || (
          p.type === 'welcome'
            ? ['🎉 Welcome to Prashanth Enterprises!', '👏 So glad to have you on the team!', '🚀 Wishing you a wonderful journey here!']
            : p.type === 'birthday'
            ? ['🎂 Happy Birthday! Have a fantastic year ahead! 🎉', '🌟 Wishing you great health, joy, and success! 🍰', '🎊 May all your goals and dreams come true! 🎁']
            : ['🎖️ Happy Work Anniversary! Proud to work with you! 🥂', '🌟 Thank you for your immense dedication and leadership! 👏', '🚀 Wishing you many more milestones of excellence! 🏆']
        )
      }))
    : initialCelebrations;

  const [celebrations, setCelebrations] = useState(initialData);
  const [firestoreWishesByPost, setFirestoreWishesByPost] = useState({});
  const [postReactionsByPost, setPostReactionsByPost] = useState({});
  const [openCommentBoxes, setOpenCommentBoxes] = useState({});
  const [expandedCommentsPosts, setExpandedCommentsPosts] = useState({});
  const [hoveredLikePostId, setHoveredLikePostId] = useState(null);
  const likeHoverTimeoutRef = useRef(null);
  const [wishErrorToast, setWishErrorToast] = useState(null);
  const [celebrationFilter, setCelebrationFilter] = useState('all');
  const [activeWishInput, setActiveWishInput] = useState({});
  const [wishSentNotification, setWishSentNotification] = useState(null);

  const [showHolidayModal, setShowHolidayModal] = useState(false);
  const [selectedPosterModal, setSelectedPosterModal] = useState(null);
  const [showAllCelebrationsModal, setShowAllCelebrationsModal] = useState(false);
  const [allCelebrationsFilter, setAllCelebrationsFilter] = useState('all');
  const [greeting, setGreeting] = useState(() => getLocalTimeGreeting());

  // Auto-update greeting every 60 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setGreeting(getLocalTimeGreeting());
    }, 60000);
    return () => clearInterval(timer);
  }, []);
  const [openEmojiPostId, setOpenEmojiPostId] = useState(null);
  const [emojiAnchorRect, setEmojiAnchorRect] = useState(null);
  const wishInputRefs = useRef({});
  const emojiPopoverRef = useRef(null);

  // Close Emoji Picker Popover on outside click or Escape key
  useEffect(() => {
    if (!openEmojiPostId) return;
    const handleOutside = (e) => {
      if (emojiPopoverRef.current && emojiPopoverRef.current.contains(e.target)) return;
      if (e.target.closest && e.target.closest(`[data-emoji-trigger="${openEmojiPostId}"]`)) return;
      setOpenEmojiPostId(null);
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setOpenEmojiPostId(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [openEmojiPostId]);

  const handleToggleEmojiPicker = (postId, e) => {
    e.stopPropagation();
    if (openEmojiPostId === postId) {
      setOpenEmojiPostId(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    setEmojiAnchorRect({
      top: rect.top,
      bottom: rect.bottom,
      right: rect.right,
      left: rect.left,
    });
    setOpenEmojiPostId(postId);
  };

  const handleInsertEmoji = (postId, emoji) => {
    setActiveWishInput((prev) => ({
      ...prev,
      [postId]: `${prev[postId] || ''}${emoji}`,
    }));
    const inputEl = wishInputRefs.current[postId];
    if (inputEl) {
      inputEl.focus({ preventScroll: true });
    }
  };

  // Close Holiday Calendar modal on Escape key
  useEffect(() => {
    if (!showHolidayModal) return;
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setShowHolidayModal(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [showHolidayModal]);

  // Close All Celebrations modal on Escape key
  useEffect(() => {
    if (!showAllCelebrationsModal) return;
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setShowAllCelebrationsModal(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [showAllCelebrationsModal]);

  // Close Celebration Poster modal on Escape key
  useEffect(() => {
    if (!selectedPosterModal) return;
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setSelectedPosterModal(null);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [selectedPosterModal]);

  // Real-time onSnapshot subscription for celebrationWishes collection
  useEffect(() => {
    if (!isFirebaseConfigured() || !db) return;
    const unsub = onSnapshot(
      collection(db, 'celebrationWishes'),
      (snapshot) => {
        const grouped = {};
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() || {};
          const postId = data.postId;
          if (!postId) return;
          const createdMs =
            typeof data.createdAt?.toMillis === 'function'
              ? data.createdAt.toMillis()
              : (data.createdAt ? new Date(data.createdAt).getTime() : 0);
          if (!grouped[postId]) grouped[postId] = [];
          grouped[postId].push({
            id: docSnap.id,
            postId,
            from: data.authorName || 'Colleague',
            role: data.authorRole || 'Team Member',
            avatar: data.authorAvatar || '',
            message: data.message || '',
            likes: Number(data.likes || 0),
            likedBy: Array.isArray(data.likedBy) ? data.likedBy : [],
            createdMs,
            time: createdMs ? new Date(createdMs).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'Just now',
            isFirestore: true,
          });
        });
        Object.keys(grouped).forEach((pid) => {
          grouped[pid].sort((a, b) => (b.createdMs || 0) - (a.createdMs || 0));
        });
        setFirestoreWishesByPost(grouped);
      },
      (err) => {
        console.error('[Wishes & Celebrations] Failed to subscribe to celebrationWishes:', err);
        setWishErrorToast('Unable to load live celebration wishes from Firestore.');
        setTimeout(() => setWishErrorToast(null), 4000);
      }
    );
    return () => unsub();
  }, []);

  // Real-time onSnapshot subscription for celebrationReactions collection
  useEffect(() => {
    if (!isFirebaseConfigured() || !db) return;
    const unsub = onSnapshot(
      collection(db, 'celebrationReactions'),
      (snapshot) => {
        const map = {};
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() || {};
          map[docSnap.id] = data.reactions || {};
        });
        setPostReactionsByPost(map);
      },
      (err) => {
        console.error('[Wishes & Celebrations] Failed to subscribe to celebrationReactions:', err);
      }
    );
    return () => unsub();
  }, []);

  // Sync celebrations when store updates
  React.useEffect(() => {
    if (storePosts && storePosts.length > 0) {
      setCelebrations(storePosts.map(p => ({
        id: p.id,
        type: p.type === 'welcome' ? 'new_joinee' : p.type,
        employeeId: p.employeeId,
        employeeName: p.employeeName,
        role: p.employeeRole,
        department: p.department || 'Prashanth Enterprises',
        branch: p.branch || p.workLocation || '',
        avatar: p.employeeAvatar,
        date: p.eventDate,
        badge: p.badgeText || (p.type === 'welcome' ? 'New Joiner' : p.type === 'birthday' ? 'Birthday' : 'Anniversary'),
        title: p.badgeTitle || (p.type === 'welcome' ? 'Welcome to Prashanth Enterprises!' : p.type === 'birthday' ? 'Happy Birthday!' : 'Happy Work Anniversary!'),
        subtitle: p.subtitle || (p.type === 'welcome' ? 'New Joiner' : p.type === 'birthday' ? 'Birthday Celebration' : 'Work Anniversary'),
        posterUrl: p.posterUrl,
        message: p.message || p.description || p.caption || '',
        likes: p.likesCount || (p.likes ? p.likes.length : 12),
        wishes: (p.wishes || []).map(w => ({
          id: w.id,
          from: w.senderName || w.from,
          role: w.senderRole || w.role,
          avatar: w.senderAvatar || w.avatar,
          message: w.text || w.message,
          time: w.createdAt ? 'Recently' : (w.time || 'Today'),
          likes: 1
        })),
        quickWishes: p.quickWishes || (
          p.type === 'welcome'
            ? ['🎉 Welcome to Prashanth Enterprises!', '👏 So glad to have you on the team!', '🚀 Wishing you a wonderful journey here!']
            : p.type === 'birthday'
            ? ['🎂 Happy Birthday! Have a fantastic year ahead! 🎉', '🌟 Wishing you great health, joy, and success! 🍰', '🎊 May all your goals and dreams come true! 🎁']
            : ['🎖️ Happy Work Anniversary! Proud to work with you! 🥂', '🌟 Thank you for your immense dedication and leadership! 👏', '🚀 Wishing you many more milestones of excellence! 🏆']
        )
      })));
    }
  }, [storePosts]);

  const upcomingFestival = {
    name: "Diwali (Festival of Lights)",
    badge: "Upcoming Major Festival 🪔",
    date: "25 Nov 2026",
    day: "Wednesday",
    holidayType: "Mandatory Corporate Paid Holiday",
    note: "Prashanth Enterprises Annual Festive Holiday",
    daysLeft: "In 5 Days"
  };

  const annualHolidayCalendar = [
    { id: 1, date: "01 Jan 2026", day: "Thursday", name: "New Year's Day 🎉", type: "National Holiday", past: true },
    { id: 2, date: "15 Jan 2026", day: "Thursday", name: "Makar Sankranti / Pongal 🌾", type: "Festive Holiday", past: true },
    { id: 3, date: "26 Jan 2026", day: "Monday", name: "Republic Day 🇮🇳", type: "National Holiday", past: true },
    { id: 4, date: "16 Feb 2026", day: "Monday", name: "Maha Shivratri 🔱", type: "Festive Holiday", past: true },
    { id: 5, date: "04 Mar 2026", day: "Wednesday", name: "Holi (Festival of Colors) 🎨", type: "Festive Holiday", past: true },
    { id: 6, date: "20 Mar 2026", day: "Friday", name: "Ugadi / Gudi Padwa 🌸", type: "Regional Festival", past: true },
    { id: 7, date: "03 Apr 2026", day: "Friday", name: "Good Friday ✝️", type: "Public Holiday", past: true },
    { id: 8, date: "21 Apr 2026", day: "Tuesday", name: "Eid-ul-Fitr (Ramzan) 🌙", type: "Public Holiday", past: true },
    { id: 9, date: "15 Aug 2026", day: "Saturday", name: "Independence Day 🇮🇳", type: "National Holiday", past: true },
    { id: 10, date: "14 Sep 2026", day: "Monday", name: "Ganesh Chaturthi 🐘", type: "Festive Holiday", past: true },
    { id: 11, date: "02 Oct 2026", day: "Friday", name: "Mahatma Gandhi Jayanti 🕊️", type: "National Holiday", past: true },
    { id: 12, date: "20 Oct 2026", day: "Tuesday", name: "Dussehra (Vijayadashami) 🏹", type: "Festive Holiday", past: true },
    { id: 13, date: "08 Nov 2026", day: "Sunday", name: "Diwali (Deepavali) 🪔", type: "Festival of Lights", past: true },
    { id: 14, date: "25 Nov 2026", day: "Wednesday", name: "Guru Nanak Jayanti ✨", type: "Public Holiday", upcoming: true },
    { id: 15, date: "25 Dec 2026", day: "Friday", name: "Christmas Day 🎄", type: "Public Holiday", upcoming: true },
    { id: 16, date: "01 Jan 2027", day: "Friday", name: "New Year's Day 2027 🎊", type: "Public Holiday", upcoming: true },
    { id: 17, date: "14 Jan 2027", day: "Thursday", name: "Sankranti / Pongal 2027 🪁", type: "Festive Holiday", upcoming: true }
  ];

  const userLeaves = [
    { code: 'CL', name: 'Casual Leave', available: '4.5', total: '6', color: 'bg-amber-50 text-amber-700 border-amber-200' },
    { code: 'SL', name: 'Sick Leave', available: '6.0', total: '8', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    { code: 'PL', name: 'Privilege Leave', available: '14.5', total: '18', color: 'bg-blue-50 text-blue-700 border-blue-200' },
    { code: 'COMP', name: 'Comp Off', available: '2.0', total: '2', color: 'bg-purple-50 text-purple-700 border-purple-200' },
  ];

  const announcements = [
    {
      id: "ANN-1",
      badge: "Milestone",
      badgeColor: "bg-purple-50 text-purple-700 border-purple-200",
      title: "Prashanth Enterprises Achieves ISO 27001 Certification",
      date: "Nov 14"
    },
    {
      id: "ANN-2",
      badge: "HR Notice",
      badgeColor: "bg-blue-50 text-blue-700 border-blue-200",
      title: "Diwali Festive Bonus & 2027 Holiday Schedule Released 🪔",
      date: "Nov 12"
    },
    {
      id: "ANN-3",
      badge: "Infrastructure",
      badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
      title: "New Matrix Biometric Touchless Terminals Active Across All Hubs",
      date: "Nov 10"
    }
  ];

  const handleSendWish = async (celebrationId, customText) => {
    const textToSend = customText || activeWishInput[celebrationId];
    if (!textToSend || !textToSend.trim()) return;
    const trimmedMessage = textToSend.trim();
    const targetPost = celebrations.find(c => c.id === celebrationId);
    const postId = getDeterministicPostId(targetPost || { id: celebrationId });

    if (isFirebaseConfigured() && db) {
      try {
        await addDoc(collection(db, 'celebrationWishes'), {
          postId,
          authorId: activeUser.id,
          authorName: activeUser.name,
          authorRole: activeUser.role || activeUser.systemRole || 'Team Member',
          authorAvatar: activeUser.avatar || '',
          message: trimmedMessage,
          likes: 0,
          likedBy: [],
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.error('[Wishes & Celebrations] Failed to save wish to Firestore:', err);
        setWishErrorToast('Failed to save your wish to Firestore. Please try again.');
        setTimeout(() => setWishErrorToast(null), 4000);
        return;
      }
    } else {
      const newWish = {
        id: `w-${Date.now()}`,
        from: activeUser.name,
        role: activeUser.role,
        avatar: activeUser.avatar,
        message: trimmedMessage,
        time: 'Just now',
        likes: 0,
        likedBy: [],
      };
      setCelebrations(prev => prev.map(c => (
        c.id === celebrationId ? { ...c, wishes: [newWish, ...(c.wishes || [])] } : c
      )));
    }

    // Also mirror in local store if available
    try {
      if (hrmStore && hrmStore.addCelebrationWish) {
        hrmStore.addCelebrationWish(celebrationId, {
          senderId: activeUser.id,
          senderName: activeUser.name,
          senderAvatar: activeUser.avatar,
          senderRole: activeUser.role,
          text: trimmedMessage,
        });
      }
    } catch (_) {}

    // Clear input, expand comments list & close emoji picker
    setActiveWishInput(prev => ({ ...prev, [celebrationId]: '' }));
    setExpandedCommentsPosts(prev => ({ ...prev, [celebrationId]: true }));
    if (openEmojiPostId === celebrationId) {
      setOpenEmojiPostId(null);
    }

    // Show celebratory feedback
    setWishSentNotification(celebrationId);
    setTimeout(() => {
      setWishSentNotification(null);
    }, 3500);
  };

  const handleLikeWish = async (celebrationId, wishId) => {
    const targetPost = celebrations.find(c => c.id === celebrationId);
    const postId = getDeterministicPostId(targetPost || { id: celebrationId });
    const firestoreWishes = firestoreWishesByPost[postId] || [];
    const targetFirestoreWish = firestoreWishes.find(w => w.id === wishId);

    if (isFirebaseConfigured() && db && targetFirestoreWish?.isFirestore) {
      const alreadyLiked = (targetFirestoreWish.likedBy || []).includes(activeUser.id);
      try {
        await setDoc(
          doc(db, 'celebrationWishes', wishId),
          {
            likes: increment(alreadyLiked ? -1 : 1),
            likedBy: alreadyLiked ? arrayRemove(activeUser.id) : arrayUnion(activeUser.id),
          },
          { merge: true }
        );
      } catch (err) {
        console.error('[Wishes & Celebrations] Failed to update like in Firestore:', err);
        setWishErrorToast('Failed to update like in Firestore. Please try again.');
        setTimeout(() => setWishErrorToast(null), 4000);
      }
      return;
    }

    // Fallback for default/seeded local wishes
    setCelebrations(prev => prev.map(c => {
      if (c.id === celebrationId) {
        return {
          ...c,
          wishes: c.wishes.map(w => {
            if (w.id === wishId) {
              return { ...w, likes: (w.likes || 0) + 1 };
            }
            return w;
          })
        };
      }
      return c;
    }));

    try {
      if (hrmStore && hrmStore.likeCelebrationWish) {
        hrmStore.likeCelebrationWish(celebrationId, activeUser.id, activeUser.name);
      }
    } catch (_) {}
  };

  const handleTogglePostReaction = async (item, emoji) => {
    const postId = item.postId || getDeterministicPostId(item);
    const userId = activeUser?.id || 'guest';
    const currentReactions = postReactionsByPost[postId] || {};
    const existingReaction = currentReactions[userId];
    const isRemoving = existingReaction === emoji;

    // Optimistic update
    setPostReactionsByPost((prev) => {
      const nextForPost = { ...(prev[postId] || {}) };
      if (isRemoving) {
        delete nextForPost[userId];
      } else {
        nextForPost[userId] = emoji;
      }
      return { ...prev, [postId]: nextForPost };
    });
    setHoveredLikePostId(null);

    if (isFirebaseConfigured() && db) {
      try {
        await setDoc(
          doc(db, 'celebrationReactions', postId),
          {
            reactions: {
              [userId]: isRemoving ? deleteField() : emoji,
            },
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (err) {
        console.error('[Wishes & Celebrations] Failed to save reaction to Firestore:', err);
        setWishErrorToast('Failed to save your reaction to Firestore.');
        setTimeout(() => setWishErrorToast(null), 4000);
      }
    }
  };

  const celebrationsWithFirestoreWishes = celebrations.map((item) => {
    const postId = getDeterministicPostId(item);
    const fsWishes = firestoreWishesByPost[postId] || [];
    const defaultWishes = item.wishes || [];
    const fsMsgKeys = new Set(fsWishes.map((w) => `${w.from}::${w.message}`));
    const mergedWishes = [
      ...fsWishes,
      ...defaultWishes.filter((w) => !fsMsgKeys.has(`${w.from}::${w.message}`)),
    ];
    return { ...item, postId, wishes: mergedWishes };
  });

  const filteredCelebrations = celebrationsWithFirestoreWishes.filter(item => {
    if (celebrationFilter === 'all') return true;
    if (celebrationFilter === 'new_joinee') return item.type === 'new_joinee';
    if (celebrationFilter === 'birthday') return item.type === 'birthday';
    if (celebrationFilter === 'anniversary') return item.type === 'anniversary';
    return true;
  });

  return (
    <div className="space-y-6 animate-fade-in">
      {wishErrorToast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-600 px-4 py-3 text-xs font-semibold text-white shadow-lg">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{wishErrorToast}</span>
        </div>
      )}
      {accessDeniedMsg && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            <span>{accessDeniedMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setAccessDeniedMsg(null)}
            className="rounded p-1 text-rose-500 hover:bg-rose-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {/* Welcome Banner */}
      <div className="rounded-xl bg-brand-900 px-5 py-3.5 sm:px-6 sm:py-4 text-white shadow-xs border border-brand-800/80">
        <div className="flex items-center">
          <h1 className="text-lg sm:text-xl font-bold tracking-tight leading-snug">
            {greeting}, {activeUser?.name || 'Prashanth Reddy'}!
          </h1>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 2-COLUMN RESPONSIVE ENTERPRISE DASHBOARD GRID           */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6">
        {/* Left Column (lg:col-span-4 — 3 Stacked Containers) */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          {/* Container 1 (Top): Upcoming Holiday with Festival Poster */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 border border-amber-200/60 shadow-2xs">
                  <PartyPopper className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Upcoming Holiday</h3>
                  <p className="text-[11px] text-slate-500">Official Festive & Public Holidays</p>
                </div>
              </div>
              <button
                onClick={() => setShowHolidayModal(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold text-brand-700 hover:text-brand-800 bg-brand-50 hover:bg-brand-100/70 border border-brand-200/60 transition shadow-2xs active:scale-95"
              >
                <span>View All</span>
                <ChevronRight className="h-3 w-3" />
              </button>
            </div>

            {/* Visual Festival Poster / Banner */}
            <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-amber-600 to-orange-700 p-5 text-white shadow-xs">
              <div className="relative z-10 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-black/25 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-100 border border-white/20">
                    <Sparkles className="h-3 w-3 text-amber-300" />
                    <span>{upcomingFestival.badge}</span>
                  </span>
                  <span className="rounded-full bg-white/20 backdrop-blur-xs px-2.5 py-0.5 text-[10px] font-bold text-white border border-white/30 shadow-2xs">
                    {upcomingFestival.daysLeft}
                  </span>
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-xl sm:text-2xl font-black tracking-tight text-white drop-shadow-sm">
                      {upcomingFestival.name}
                    </h4>
                  </div>
                  <p className="text-xs text-amber-100 font-medium mt-0.5 opacity-95">
                    {upcomingFestival.note}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-white/25 pt-3 mt-1">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 backdrop-blur-md text-amber-200 border border-white/30 shadow-inner">
                      <Calendar className="h-4.5 w-4.5 text-white" />
                    </div>
                    <div>
                      <span className="block text-sm font-black text-white leading-tight">{upcomingFestival.date}</span>
                      <span className="block text-[11px] text-amber-200 font-medium">{upcomingFestival.day} • {upcomingFestival.holidayType}</span>
                    </div>
                  </div>

                  <button
                    onClick={() => setShowHolidayModal(true)}
                    className="inline-flex items-center gap-1 rounded-xl bg-white text-slate-900 hover:bg-amber-50 px-3 py-1.5 text-xs font-bold shadow-xs transition active:scale-95"
                  >
                    <span>Full Calendar</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Container 2 (Middle): Leave Balance */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 border border-blue-200/60 shadow-2xs">
                  <Calendar className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Leave Balance</h3>
                  <p className="text-[11px] text-slate-500">Available leaves & annual quota</p>
                </div>
              </div>
              <Link
                to="/me?tab=leave&apply=true"
                className="text-[11px] font-bold text-brand-700 hover:underline"
              >
                Apply Leave
              </Link>
            </div>

            {/* Leave Balance Grid */}
            <div className="grid grid-cols-2 gap-2.5">
              {userLeaves.map((l) => (
                <div
                  key={l.code}
                  className={`rounded-xl p-3 border ${l.color} shadow-2xs flex items-center justify-between`}
                >
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider opacity-75">{l.code}</span>
                    <span className="text-xs font-semibold opacity-90 truncate block max-w-[90px]">{l.name}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-base font-black">{l.available}</span>
                    <span className="text-[10px] opacity-60">/{l.total}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Container 3 (Bottom): Company Announcements */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3.5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-50 text-purple-600 border border-purple-200/60 shadow-2xs">
                  <Megaphone className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Company Announcements</h3>
                  <p className="text-[11px] text-slate-500">Corporate notices & official bulletins</p>
                </div>
              </div>
            </div>

            {/* Announcements List */}
            <div className="space-y-2.5">
              {announcements.map((ann) => (
                <div
                  key={ann.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-100 hover:border-slate-200 transition"
                >
                  <div className="flex items-center justify-between text-[10px] font-bold mb-1">
                    <span className={`px-2 py-0.5 rounded-md border ${ann.badgeColor}`}>{ann.badge}</span>
                    <span className="text-slate-400 font-normal">{ann.date}</span>
                  </div>
                  <p className="text-xs font-bold text-slate-800 line-clamp-1">{ann.title}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column (lg:col-span-8 — Wishes & Celebrations) */}
        <div className="lg:col-span-8">
          <div className="w-full rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
            {/* Header with celebration category filter */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3 flex-wrap">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-tr from-pink-500 to-amber-500 text-white shadow-sm shadow-pink-500/20">
                  <PartyPopper className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">
                      Wishes & Celebrations
                    </h2>
                    <span className="rounded-full bg-pink-50 px-2 py-0.5 text-[10px] font-bold text-pink-700 border border-pink-200">
                      {celebrations.length} Active
                    </span>
                    <button
                      onClick={() => setShowAllCelebrationsModal(true)}
                      className="ml-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold text-brand-700 hover:text-brand-800 bg-brand-50 hover:bg-brand-100/70 border border-brand-200/60 transition shadow-2xs active:scale-95"
                    >
                      <span>View All</span>
                      <ChevronRight className="h-3 w-3" />
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Welcome new joinees and share hearty birthday & work anniversary wishes with team members!
                  </p>
                </div>
              </div>

              {/* Filter Pills */}
              <div className="flex items-center gap-1 overflow-x-auto bg-slate-100 p-1 rounded-xl shrink-0 max-w-full">
                <button
                  onClick={() => setCelebrationFilter('all')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition ${
                    celebrationFilter === 'all'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All ({celebrations.length})
                </button>
                <button
                  onClick={() => setCelebrationFilter('new_joinee')}
                  className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg transition ${
                    celebrationFilter === 'new_joinee'
                      ? 'bg-white text-brand-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserPlus className="h-3 w-3" />
                  <span>New Joinees</span>
                </button>
                <button
                  onClick={() => setCelebrationFilter('birthday')}
                  className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg transition ${
                    celebrationFilter === 'birthday'
                      ? 'bg-white text-amber-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Cake className="h-3 w-3" />
                  <span>Birthdays</span>
                </button>
                <button
                  onClick={() => setCelebrationFilter('anniversary')}
                  className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg transition ${
                    celebrationFilter === 'anniversary'
                      ? 'bg-white text-purple-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Award className="h-3 w-3" />
                  <span>Anniversaries</span>
                </button>
              </div>
            </div>

            {/* List of Celebrations & Wish Cards */}
            <div className="space-y-4">
              {filteredCelebrations.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  No celebrations found under this category today.
                </div>
              ) : (
                filteredCelebrations.map((item) => {
                  const isNewJoinee = item.type === 'new_joinee';
                  const isBirthday = item.type === 'birthday';
                  const isAnniversary = item.type === 'anniversary';
                  const branchHr = resolveBranchHrForPost(item, liveEmployeesList);

                  return (
                    <div
                      key={item.id}
                      className={`relative rounded-2xl border transition-all ${
                        isNewJoinee
                          ? 'border-blue-200 bg-gradient-to-br from-blue-50/40 via-white to-slate-50/60'
                          : isBirthday
                          ? 'border-pink-200 bg-gradient-to-br from-pink-50/40 via-white to-amber-50/40'
                          : 'border-purple-200 bg-gradient-to-br from-purple-50/40 via-white to-indigo-50/40'
                      } p-4 sm:p-5 shadow-xs`}
                    >
                      {/* Top Row: Matched Branch HR Photo & Name + Employee Name & Greeting */}
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="flex items-center gap-3.5">
                          <BranchHrAvatar hr={branchHr} isNewJoinee={isNewJoinee} isBirthday={isBirthday} />

                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-sm font-bold text-slate-900">
                                {branchHr.name}
                              </h3>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                                {branchHr.roleTag}
                              </span>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                isNewJoinee
                                  ? 'bg-blue-100 text-blue-800 border border-blue-200'
                                  : isBirthday
                                  ? 'bg-pink-100 text-pink-800 border border-pink-200'
                                  : 'bg-purple-100 text-purple-800 border border-purple-200'
                              }`}>
                                {item.badge}
                              </span>
                            </div>

                            <p className="text-xs text-slate-700 mt-0.5 font-semibold">
                              {item.employeeName} • <span className="font-medium text-slate-600">{item.department}</span>
                            </p>
                            <p className="text-[11px] font-semibold text-brand-700 mt-0.5 flex items-center gap-1">
                              <Sparkles className="h-3 w-3 text-amber-500" />
                              <span>{item.title} ({item.subtitle})</span>
                            </p>
                          </div>
                        </div>

                        {/* Date Pill */}
                        <div className="text-left sm:text-right text-[11px] text-slate-500 font-medium shrink-0">
                          <span className="inline-flex items-center gap-1 rounded-lg bg-white/80 border border-slate-200 px-2.5 py-1">
                            <Calendar className="h-3 w-3 text-slate-400" />
                            <span>{item.date}</span>
                          </span>
                        </div>
                      </div>

                      {/* Personalized Celebration Poster Card */}
                      {item.posterUrl && (
                        <div
                          onClick={() => setSelectedPosterModal(item)}
                          className="mt-3.5 relative rounded-xl border border-slate-200/90 cursor-pointer group shadow-2xs bg-slate-950/95 overflow-hidden"
                        >
                          <img
                            src={item.posterUrl}
                            alt={`${item.employeeName} Celebration Poster`}
                            className="w-full h-auto object-contain mx-auto block transition-transform duration-200"
                          />
                          <div className="absolute inset-0 bg-slate-900/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-bold gap-1.5 pointer-events-none">
                            <Eye className="h-4 w-4" />
                            <span>Click to View Full Personalized Celebration Poster</span>
                          </div>
                          <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/60 backdrop-blur-xs text-[10px] font-semibold text-white/90 flex items-center gap-1 pointer-events-none">
                            <Sparkles className="w-3 h-3 text-amber-300" />
                            <span>Celebration Poster</span>
                          </div>
                        </div>
                      )}

                      {/* Complete Post Caption / Description Below Poster */}
                      {(item.message || item.description || item.caption) && (
                        <div className="mt-3.5 rounded-xl bg-white/85 border border-slate-200/80 px-3.5 py-3">
                          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line break-words">
                            {item.message || item.description || item.caption}
                          </p>
                        </div>
                      )}

                      {/* Social Action Bar Row */}
                      {(() => {
                        const postId = item.postId || getDeterministicPostId(item);
                        const reactionsMap = postReactionsByPost[postId] || {};
                        const reactionEntries = Object.values(reactionsMap);
                        const reactionCount = reactionEntries.length;
                        const userReaction = reactionsMap[activeUser?.id] || null;
                        const displayEmoji = userReaction || reactionEntries[0] || '👍';
                        const commentCount = (item.wishes || []).length;
                        const isCommentBoxOpen = Boolean(openCommentBoxes[item.id]);
                        const isCommentsExpanded = Boolean(expandedCommentsPosts[item.id]);

                        return (
                          <div className="mt-4 pt-3 border-t border-slate-100 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              {/* Left: Like (with Hover 6-Emoji Reaction Bar) + Comment */}
                              <div className="flex items-center gap-1.5 sm:gap-2">
                                <div
                                  className="relative"
                                  onMouseEnter={() => {
                                    if (likeHoverTimeoutRef.current) clearTimeout(likeHoverTimeoutRef.current);
                                    setHoveredLikePostId(item.id);
                                  }}
                                  onMouseLeave={() => {
                                    likeHoverTimeoutRef.current = setTimeout(() => {
                                      setHoveredLikePostId((prev) => (prev === item.id ? null : prev));
                                    }, 180);
                                  }}
                                >
                                  {hoveredLikePostId === item.id && (
                                    <div className="absolute bottom-full left-0 mb-2 z-30 flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-1.5 shadow-xl ring-1 ring-black/5 animate-fade-in">
                                      {POST_REACTION_EMOJIS.map((emoji) => (
                                        <button
                                          key={emoji}
                                          type="button"
                                          onClick={() => handleTogglePostReaction(item, emoji)}
                                          className={`flex h-8 w-8 items-center justify-center rounded-full text-lg transition hover:scale-125 hover:bg-slate-100 active:scale-95 ${
                                            userReaction === emoji ? 'bg-brand-50 ring-1 ring-brand-200' : ''
                                          }`}
                                          title={`React with ${emoji}`}
                                        >
                                          {emoji}
                                        </button>
                                      ))}
                                    </div>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => handleTogglePostReaction(item, userReaction || '👍')}
                                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                                      userReaction
                                        ? 'bg-brand-50 text-brand-700 border border-brand-200'
                                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-transparent'
                                    }`}
                                  >
                                    {userReaction ? (
                                      <span className="text-sm leading-none">{userReaction}</span>
                                    ) : (
                                      <ThumbsUp className="h-3.5 w-3.5" />
                                    )}
                                    <span>{userReaction ? 'Liked' : 'Like'}</span>
                                  </button>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenCommentBoxes((prev) => ({
                                      ...prev,
                                      [item.id]: !prev[item.id],
                                    }));
                                  }}
                                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                                    isCommentBoxOpen
                                      ? 'bg-slate-100 text-slate-900'
                                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                                  }`}
                                >
                                  <MessageSquare className="h-3.5 w-3.5" />
                                  <span>Comment</span>
                                </button>
                              </div>

                              {/* Right: Live Reaction & Clickable Comment Counts */}
                              <div className="flex items-center gap-2 text-[11px] font-medium text-slate-500">
                                {reactionCount > 0 && (
                                  <span className="inline-flex items-center gap-1 text-slate-600">
                                    <span>{displayEmoji}</span>
                                    <span>
                                      {reactionCount} reaction{reactionCount === 1 ? '' : 's'}
                                    </span>
                                  </span>
                                )}
                                {reactionCount > 0 && <span>•</span>}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedCommentsPosts((prev) => ({
                                      ...prev,
                                      [item.id]: !prev[item.id],
                                    }))
                                  }
                                  className="font-semibold text-slate-600 hover:text-brand-700 hover:underline transition"
                                >
                                  {commentCount} Comment{commentCount === 1 ? '' : 's'}
                                </button>
                              </div>
                            </div>

                            {/* Collapsible Comment Input Box (Opens when clicking Comment) */}
                            {isCommentBoxOpen && (
                              <div className="flex items-center gap-2.5 pt-1 animate-fade-in">
                                <img
                                  src={activeUser?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
                                  alt={activeUser?.name || 'User'}
                                  className="h-8 w-8 rounded-full object-cover ring-1 ring-slate-200 shrink-0 bg-slate-100"
                                />
                                <div className="relative flex-1">
                                  <input
                                    ref={(el) => {
                                      if (el) wishInputRefs.current[item.id] = el;
                                    }}
                                    type="text"
                                    placeholder="Write your comment here... Press ENTER to submit."
                                    value={activeWishInput[item.id] || ''}
                                    onChange={(e) => setActiveWishInput({ ...activeWishInput, [item.id]: e.target.value })}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') handleSendWish(item.id);
                                    }}
                                    className="w-full rounded-full border border-slate-200 bg-white py-2 pl-4 pr-10 text-xs font-medium text-slate-800 placeholder:text-slate-400 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 transition"
                                  />
                                  <button
                                    type="button"
                                    data-emoji-trigger={item.id}
                                    onClick={(e) => handleToggleEmojiPicker(item.id, e)}
                                    aria-label="Insert emoji"
                                    aria-expanded={openEmojiPostId === item.id}
                                    title="Add celebration emoji"
                                    className={`absolute right-2.5 top-1.5 rounded-full p-1 transition ${
                                      openEmojiPostId === item.id
                                        ? 'bg-brand-50 text-brand-600'
                                        : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600'
                                    }`}
                                  >
                                    <Smile className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>
                            )}

                            {/* Wish Sent Alert Toast */}
                            {wishSentNotification === item.id && (
                              <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-2 text-xs font-semibold text-emerald-800 animate-fade-in">
                                <Sparkles className="h-4 w-4 text-emerald-600" />
                                <span>Your comment has been posted! 🎉</span>
                              </div>
                            )}

                            {/* Collapsible Comments List (Opens when clicking X Comments) */}
                            {isCommentsExpanded && (
                              <div className="pt-2 border-t border-slate-100 space-y-2 animate-fade-in">
                                {commentCount === 0 ? (
                                  <p className="py-2 text-center text-xs text-slate-400 italic">
                                    Be the first person to comment
                                  </p>
                                ) : (
                                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                                    {item.wishes.map((w) => (
                                      <div
                                        key={w.id}
                                        className="flex items-start justify-between gap-2.5 rounded-xl bg-white/90 border border-slate-100 p-2.5 text-xs shadow-2xs"
                                      >
                                        <div className="flex items-start gap-2.5">
                                          <img
                                            src={w.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
                                            alt={w.from}
                                            className="h-7 w-7 rounded-full object-cover ring-1 ring-slate-200 shrink-0 mt-0.5 bg-slate-100"
                                          />
                                          <div>
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                              <span className="font-bold text-slate-900">{w.from}</span>
                                              <span className="text-[10px] text-slate-400">({w.role})</span>
                                              <span className="text-[10px] text-slate-400">• {w.time}</span>
                                            </div>
                                            <p className="mt-1 text-slate-700 leading-relaxed font-normal">
                                              {w.message}
                                            </p>
                                          </div>
                                        </div>

                                        <button
                                          type="button"
                                          onClick={() => handleLikeWish(item.id, w.id)}
                                          className="flex items-center gap-1 text-[11px] text-rose-500 hover:text-rose-600 font-semibold shrink-0 p-1 rounded-md hover:bg-rose-50 transition"
                                          title="Like this comment"
                                        >
                                          <Heart className="h-3.5 w-3.5 fill-rose-500" />
                                          <span>{w.likes || 0}</span>
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* FULL YEAR HOLIDAY CALENDAR MODAL (VIEW ALL POPUP)       */}
      {/* ======================================================== */}
      {showHolidayModal && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Annual Holiday Calendar 2026 - 2027"
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4"
          onClick={() => setShowHolidayModal(false)}
        >
          <div
            className="relative bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[85vh] overflow-y-auto flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 p-4 sm:p-5 bg-white">
              <div className="flex items-center gap-3 min-w-0 pr-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-amber-500 to-orange-500 text-white shadow-sm shadow-amber-500/20 shrink-0">
                  <PartyPopper className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 flex-wrap">
                    <span>Annual Holiday Calendar</span>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 border border-amber-200">
                      2026 – 2027
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Approved Public &amp; Festive Holidays for Prashanth Enterprises
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowHolidayModal(false)}
                className="h-9 w-9 shrink-0 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition active:scale-95"
                title="Close"
                aria-label="Close Holiday Calendar modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body: List of Holidays */}
            <div className="p-4 sm:p-5 space-y-2.5 divide-y divide-slate-100">
              {(annualHolidayCalendar || []).map((h) => (
                <div
                  key={h.id}
                  className={`pt-2.5 first:pt-0 flex items-center justify-between gap-3 p-2.5 rounded-xl transition ${
                    h.upcoming
                      ? 'bg-amber-50/70 border border-amber-200/80 shadow-2xs'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`flex flex-col items-center justify-center h-12 w-14 rounded-xl border font-mono shrink-0 ${
                      h.upcoming
                        ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                        : 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}>
                      <span className="text-[10px] font-bold uppercase leading-none">{(h.date || '').split(' ')[1] || ''}</span>
                      <span className="text-base font-black leading-tight">{(h.date || '').split(' ')[0] || ''}</span>
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs sm:text-sm font-bold text-slate-900">{h.name}</span>
                        {h.upcoming && (
                          <span className="rounded-full bg-amber-200/90 text-amber-900 px-2 py-0.5 text-[9px] font-extrabold border border-amber-300">
                            Upcoming
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {h.day} • <span className="font-medium text-slate-600">{h.type}</span>
                      </p>
                    </div>
                  </div>

                  <span className={`text-[10px] font-bold px-2.5 py-1 rounded-lg shrink-0 ${
                    h.upcoming
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      : 'bg-slate-100 text-slate-500'
                  }`}>
                    {h.upcoming ? 'Mandatory Off' : 'Holiday'}
                  </span>
                </div>
              ))}
            </div>

            {/* Modal Footer */}
            <div className="sticky bottom-0 flex items-center justify-between border-t border-slate-100 p-4 bg-slate-50 text-xs">
              <span className="text-slate-500 text-[11px]">
                Total {(annualHolidayCalendar || []).length} corporate holidays configured across all hubs.
              </span>
              <button
                type="button"
                onClick={() => setShowHolidayModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition active:scale-95"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Celebration Poster Fullscreen Modal (Rendered in document.body via createPortal) */}
      {selectedPosterModal && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Celebration Poster Preview"
          onClick={() => setSelectedPosterModal(null)}
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-800"
          >
            {/* Modal Header with Prominent Top-Right X Close Button */}
            <div className="flex items-center justify-between border-b border-slate-800 p-4 bg-slate-900 text-white">
              <div className="flex items-center gap-2.5 min-w-0 pr-2">
                <Sparkles className="h-5 w-5 text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm font-bold truncate">
                    {selectedPosterModal.employeeName} • {selectedPosterModal.badge}
                  </h3>
                  <p className="text-[11px] text-slate-400 truncate">
                    {selectedPosterModal.role} • {selectedPosterModal.department}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedPosterModal(null)}
                className="h-9 w-9 shrink-0 rounded-xl border border-slate-600 bg-slate-800 text-white hover:bg-slate-700 flex items-center justify-center transition active:scale-95"
                title="Close"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Poster Canvas / Image Display */}
            <div className="p-2 sm:p-4 bg-slate-950 flex items-center justify-center overflow-y-auto max-h-[65vh]">
              <img
                src={selectedPosterModal.posterUrl}
                alt={`${selectedPosterModal.employeeName} Celebration Poster`}
                className="max-w-full h-auto max-h-[60vh] object-contain rounded-lg shadow-xl"
              />
            </div>

            {/* Modal Footer with Full Caption & Download */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-100 p-4 bg-slate-50 text-xs">
              <span className="text-slate-700 italic whitespace-pre-line break-words leading-relaxed">
                "{selectedPosterModal.message || selectedPosterModal.description || selectedPosterModal.caption || selectedPosterModal.title}"
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const link = document.createElement('a');
                    link.href = selectedPosterModal.posterUrl;
                    link.download = `${(selectedPosterModal.employeeName || 'Employee').replace(/\s+/g, '_')}_Celebration_Poster.png`;
                    link.click();
                  }}
                  className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs shadow-xs transition active:scale-95 flex items-center gap-1.5"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download Poster</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPosterModal(null)}
                  className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs transition active:scale-95"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* All Historical Celebrations Modal (Rendered via createPortal to document.body) */}
      {showAllCelebrationsModal && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="All Celebrations and Milestones"
          onClick={() => setShowAllCelebrationsModal(false)}
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-3xl max-h-[85vh] overflow-y-auto flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-200"
          >
            {/* Sticky Modal Header */}
            <div className="sticky top-0 z-10 border-b border-slate-100 bg-white">
              <div className="flex items-center justify-between p-4 sm:p-5 bg-gradient-to-r from-slate-900 to-indigo-950 text-white">
                <div className="flex items-center gap-2.5 min-w-0 pr-2">
                  <PartyPopper className="h-5 w-5 text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-white truncate">All Celebrations &amp; Milestones</h3>
                    <p className="text-xs text-slate-300 truncate">Browse current and recent company wishes, birthdays &amp; anniversaries</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllCelebrationsModal(false)}
                  aria-label="Close All Celebrations modal"
                  className="h-9 w-9 shrink-0 rounded-xl border border-slate-700 bg-slate-800 text-slate-200 hover:text-white hover:bg-slate-700 flex items-center justify-center transition"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Filter Tabs inside Modal */}
              <div className="flex flex-wrap items-center gap-1.5 px-4 sm:px-5 py-2.5 bg-slate-50 border-t border-slate-100">
                {[
                  { id: 'all', label: `All (${celebrationsWithFirestoreWishes.length})` },
                  { id: 'new_joinee', label: 'New Joinees' },
                  { id: 'birthday', label: 'Birthdays' },
                  { id: 'anniversary', label: 'Anniversaries' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setAllCelebrationsFilter(tab.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      allCelebrationsFilter === tab.id
                        ? 'bg-brand-600 text-white shadow-2xs'
                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 sm:p-6 space-y-4">
              {(() => {
                const list = celebrationsWithFirestoreWishes.filter((item) => {
                  if (allCelebrationsFilter === 'all') return true;
                  return item.type === allCelebrationsFilter;
                });
                if (list.length === 0) {
                  return (
                    <div className="py-10 text-center text-xs text-slate-400">
                      No celebrations found under this category.
                    </div>
                  );
                }
                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {list.map((item) => (
                      <div key={item.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white hover:border-brand-300 transition-all shadow-2xs space-y-3">
                        <div className="flex items-center gap-3">
                          <img src={item.avatar} alt={item.employeeName} className="w-12 h-12 rounded-xl object-cover ring-2 ring-slate-200" />
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-bold text-slate-900 truncate">{item.employeeName}</div>
                            <div className="text-xs text-slate-500 truncate">{item.role} • {item.department}</div>
                            <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold bg-pink-100 text-pink-800 border border-pink-200">
                              {item.badge}
                            </span>
                          </div>
                        </div>

                        {item.posterUrl && (
                          <div
                            onClick={() => setSelectedPosterModal(item)}
                            className="cursor-pointer rounded-lg overflow-hidden border border-slate-200 bg-slate-950/95 group relative"
                          >
                            <img src={item.posterUrl} alt={`${item.employeeName} Celebration Poster`} className="w-full h-auto object-contain mx-auto block" />
                            <div className="absolute inset-0 bg-slate-900/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-bold gap-1 pointer-events-none">
                              <Eye className="w-3.5 h-3.5" /> View Poster
                            </div>
                          </div>
                        )}

                        {(item.message || item.description || item.caption) && (
                          <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line break-words">
                            {item.message || item.description || item.caption}
                          </p>
                        )}

                        <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-200">
                          <span className="font-semibold text-brand-700 flex items-center gap-1">
                            <MessageSquare className="w-3.5 h-3.5" /> {(item.wishes || []).length} Comments
                          </span>
                          <span>{item.date}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>

            <div className="sticky bottom-0 border-t border-slate-100 p-4 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setShowAllCelebrationsModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Floating Emoji Picker Popover (Portaled to document.body to prevent clipping) */}
      {openEmojiPostId && emojiAnchorRect && typeof document !== 'undefined' && createPortal(
        <div
          ref={emojiPopoverRef}
          role="dialog"
          aria-label="Emoji Picker"
          style={{
            position: 'fixed',
            top: emojiAnchorRect.top > 260 ? `${emojiAnchorRect.top - 8}px` : `${emojiAnchorRect.bottom + 8}px`,
            left: `${Math.max(12, Math.min(window.innerWidth - 284, emojiAnchorRect.right - 272))}px`,
            transform: emojiAnchorRect.top > 260 ? 'translateY(-100%)' : 'none',
          }}
          className="z-[9999] w-[272px] rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl ring-1 ring-black/5 animate-fade-in"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2">
            <span className="text-[11px] font-bold text-slate-700">Add Celebration Emoji</span>
            <button
              type="button"
              onClick={() => setOpenEmojiPostId(null)}
              className="rounded-md p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Close emoji picker"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-2.5 max-h-52 overflow-y-auto">
            {CELEBRATION_EMOJI_GROUPS.map((group) => (
              <div key={group.label}>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  {group.label}
                </p>
                <div className="grid grid-cols-8 gap-1">
                  {group.emojis.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleInsertEmoji(openEmojiPostId, emoji)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-base hover:bg-brand-50 active:scale-95 transition"
                      title={emoji}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

export default Home;
