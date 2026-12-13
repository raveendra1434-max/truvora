/*
 *  * TRULEXITY GLOBAL AI — CLEAN APP.JS
 * Preserves the existing Trulexity frontend/backend contract.
 * Web search and agent capability are enabled automatically;
 * the backend decides when they are actually needed.
 */

import "./App.css";
import { languageGroups } from "./data/languageGroups";
import Select from "react-select";
import {
  useState,
  useRef,
  useEffect,
} from "react";

import {
  FiSend,
  FiPlus,
  FiMenu,
  FiCopy,
  FiUser,
  FiUpload,
  FiMic,
  FiSquare,
  FiVolume2,
} from "react-icons/fi";

import {
  CopyToClipboard,
} from "react-copy-to-clipboard";

import ReactMarkdown from "react-markdown";

import remarkGfm from "remark-gfm";

import { useDropzone }
from "react-dropzone";

import SpeechRecognition, {
  useSpeechRecognition,
} from "react-speech-recognition";


/* FIREBASE */

import {
  auth,
  googleProvider,
  saveChatToCloud,
  loadUserChats,
  sendDirectMessage,
  listenToDirectMessages,
} from "./firebase";

import {
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  onAuthStateChanged,
  signOut,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  OAuthProvider,
} from "firebase/auth";


function saveChat(chat) {
  localStorage.setItem(
    `trulexity-chat-${Date.now()}`,
    JSON.stringify(chat)
  );
}


function App() {

  const [chatMode, setChatMode] =
    useState("ai");
  /* =====================================================
     CITATIONS
  ===================================================== */

  const citationRefs = (sources = []) =>
    sources.map((source, index) => ({
      ...source,
      citationNumber: index + 1,
      sourceUrl:
        source.url ||
        source.videoUrl ||
        source.youtubeUrl ||
        "#",
    }));

  const [activeCitation, setActiveCitation] =
    useState(null);

  const [citationPreviewOpen, setCitationPreviewOpen] =
    useState(false);

  /* =====================================================
     PWA SERVICE WORKER
  ===================================================== */


    useEffect(() => {
    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault();
      setDeferredInstallPrompt(event);
    };

    window.addEventListener(
      "beforeinstallprompt",
      handleBeforeInstallPrompt
    );

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
    };
  }, []);
    const handleInstallApp = async () => {
    if (!deferredInstallPrompt) {
      return;
    }

    deferredInstallPrompt.prompt();

    await deferredInstallPrompt.userChoice;

    setDeferredInstallPrompt(null);
  };
    useEffect(() => {
    const handleAppInstalled = () => {
      setDeferredInstallPrompt(null);
    };

    window.addEventListener(
      "appinstalled",
      handleAppInstalled
    );

    return () => {
      window.removeEventListener(
        "appinstalled",
        handleAppInstalled
      );
    };
  }, []);
  /* =====================================================
     YOUTUBE URL HANDLING
  ===================================================== */

  useEffect(() => {

    const params =
      new URLSearchParams(
        window.location.search
      );

    const youtubeUrl =
      params.get("youtube");

    if (youtubeUrl) {

      const url =
        decodeURIComponent(youtubeUrl);

      handleYouTube(url);

      window.history.replaceState(
        {},
        "",
        "/"
      );
    }

  }, []);


  /* =====================================================
     BASIC STATE
  ===================================================== */

  const [input, setInput] =
    useState("");

  const [selectedVoice,
    setSelectedVoice] =
    useState("alloy");

  const [personalVoice,
    setPersonalVoice] =
    useState(null);

  const [showPersonalVoice,
    setShowPersonalVoice] =
    useState(false);


  /* =====================================================
     VOICE OPTIONS
  ===================================================== */

  const voiceOptions = [

    {
      id: "alloy",
      name: "Alloy"
    },

    {
      id: "ash",
      name: "Ash"
    },

    {
      id: "ballad",
      name: "Ballad"
    },

    {
      id: "coral",
      name: "Coral"
    },

    {
      id: "echo",
      name: "Echo"
    },

    {
      id: "fable",
      name: "Fable"
    },

    {
      id: "nova",
      name: "Nova"
    },

    {
      id: "onyx",
      name: "Onyx"
    },

    {
      id: "sage",
      name: "Sage"
    },

    {
      id: "shimmer",
      name: "Shimmer"
    },

    {
      id: "verse",
      name: "Verse"
    },

    {
      id: "marin",
      name: "Marin"
    },

    {
      id: "cedar",
      name: "Cedar"
    },

    {
      id: "personal",
      name: "🎙️ Add Personal Voice"
    },

  ];


  /* =====================================================
     LOGIN
  ===================================================== */

  const [username,
    setUsername] =
    useState("");

  const [password,
    setPassword] =
    useState("");

  const [loginError,
    setLoginError] =
    useState("");

  const [loggedIn,
  setLoggedIn] =
  useState(false);

const [showLogin,
  setShowLogin] =
  useState(false);


  /* =====================================================
     CHAT
  ===================================================== */

  const [messages,
    setMessages] =
    useState([]);

    const [directMessages,
  setDirectMessages] =
  useState([]);


  const [sidebarOpen, setSidebarOpen] = useState(
  () =>
    typeof window !== "undefined"
      ? window.innerWidth > 900
      : false
);
const [showPricing, setShowPricing] = useState(false);
/* =====================================================
   RESPONSIVE SIDEBAR STATE
   Desktop  = open
   Mobile   = closed initially
   ===================================================== */

useEffect(() => {
  const handleResize = () => {
    if (window.innerWidth <= 900) {
      setSidebarOpen(false);
    } else {
      setSidebarOpen(true);
    }
  };

  handleResize();

  window.addEventListener(
    "resize",
    handleResize
  );

  return () => {
    window.removeEventListener(
      "resize",
      handleResize
    );
  };
}, []);

  const [chats,
    setChats] =
    useState([]);


  /* =====================================================
     LOAD LOCAL CHATS
  ===================================================== */

  useEffect(() => {

    const saved = [];

    for (
      let i = 0;
      i < localStorage.length;
      i++
    ) {

      const key =
        localStorage.key(i);

      if (
        key &&
        key.startsWith(
          "trulexity-chat-"
        )
      ) {

        try {

          saved.push(
            JSON.parse(
              localStorage.getItem(
                key
              )
            )
          );

        } catch (error) {

          console.error(
            "Invalid saved chat:",
            error
          );

        }
      }
    }

    setChats(saved);

  }, []);


  const [currentChatId,
    setCurrentChatId] =
    useState(null);

  const [loading,
    setLoading] =
    useState(false);

  const [user,
    setUser] =
    useState(null);

  const AI_CONSENT_VERSION = "2026-11-30-v2";
  const [aiConsent, setAiConsent] = useState("checking");
  const [showAIConsent, setShowAIConsent] = useState(false);
  const [aiConsentBusy, setAiConsentBusy] = useState(false);
  const AI_API = "https://trulexity-api.onrender.com";

  const getAIConsentToken = async () => {
    const current = auth.currentUser;
    if (!current) throw new Error("Please sign in before using AI features.");
    return current.getIdToken();
  };

  const checkAIConsent = async (currentUser) => {
  if (!currentUser) {
    setAiConsent("signed-out");
    setShowAIConsent(false);
    return false;
  }

  try {
    const token = await currentUser.getIdToken();

    const response = await fetch(`${AI_API}/api/ai-consent`, {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    const data = await response.json();
console.log("AI CONSENT API STATUS:", response.status);
console.log("AI CONSENT DATA:", data);
console.log("FIREBASE USER:", currentUser.uid);

    if (response.ok && data.accepted === true && data.version === AI_CONSENT_VERSION) {
      setAiConsent("accepted");
      setShowAIConsent(false);
      return true;
    }

    if (response.ok && data.declined === true && data.version === AI_CONSENT_VERSION) {
      setAiConsent("declined");
      setShowAIConsent(false);
      return false;
    }

    setAiConsent("required");
    setShowAIConsent(true);
    return false;

  } catch (error) {
    console.error("AI consent status check failed:", error);
    setAiConsent("required");
    setShowAIConsent(true);
    return false;
  }
};

const deferAIConsent = () => {
  setAiConsent("required");
  setShowAIConsent(false);
};

  const acceptAIConsent = async () => {
    setAiConsentBusy(true);
    try {
      const token = await getAIConsentToken();
      const response = await fetch(`${AI_API}/api/ai-consent`, {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ accepted: true, version: AI_CONSENT_VERSION })
      });
      if (!response.ok) { const data = await response.json().catch(() => ({})); throw new Error(data.error || "Could not save your consent."); }
      setAiConsent("accepted"); setShowAIConsent(false);
    } catch (error) { alert(error.message || "Could not save consent. Please try again."); }
    finally { setAiConsentBusy(false); }
  };

const declineAIConsent = async () => {
  setAiConsentBusy(true);

  try {
    const token = await getAIConsentToken();

    const response = await fetch(`${AI_API}/api/ai-consent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        accepted: false,
        declined: true,
        version: AI_CONSENT_VERSION
      })
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || "Could not save your choice.");
    }

    setAiConsent("declined");
    setShowAIConsent(false);

  } catch (error) {
    alert(error.message || "Could not save your choice.");
  } finally {
    setAiConsentBusy(false);
  }
};

  const revokeAIConsent = async () => {
    const token = await getAIConsentToken();
    const response = await fetch(`${AI_API}/api/ai-consent`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error("Could not revoke AI data-sharing consent.");
    setAiConsent("required"); setShowAIConsent(true);
  };

const fetchAI = async (url, options = {}) => {
  const current = auth.currentUser;

  if (!current) {
    throw new Error("Please sign in before using AI features.");
  }

  const token = await current.getIdToken();

  const response = await fetch(`${AI_API}/api/ai-consent`, {
    headers: {
      Authorization: `Bearer ${token}`
    },
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error("Unable to check AI privacy consent. Please try again.");
  }

  const data = await response.json();

  if (data.accepted === true && data.version === AI_CONSENT_VERSION) {
    setAiConsent("accepted");
    setShowAIConsent(false);
  } else if (data.declined === true && data.version === AI_CONSENT_VERSION) {
    setAiConsent("declined");
    setShowAIConsent(false);
    throw new Error("You declined AI data-sharing consent. AI features are disabled until you accept.");
  } else {
    setAiConsent("required");
    setShowAIConsent(true);
    throw new Error("Please review the third-party AI data-sharing notice first.");
  }

  const headers = {
    ...(options.headers || {}),
    Authorization: `Bearer ${token}`
  };

  return fetch(url, { ...options, headers });
};



const [chatPartnerId,
  setChatPartnerId] =
  useState("");
    useEffect(() => {

    if (
      chatMode !== "user" ||
      !user?.uid ||
      !chatPartnerId
    ) {
      return;
    }

    const unsubscribe =
      listenToDirectMessages(
        user.uid,
        chatPartnerId,
        setDirectMessages
      );

    return unsubscribe;

  }, [
    chatMode,
    user,
    chatPartnerId,
  ]);
  const [chatHistory,
    setChatHistory] =
    useState([]);

  const [searchTerm,
    setSearchTerm] =
    useState("");


  /* =====================================================
     DOCUMENT / IMAGE STATE
  ===================================================== */

  const [pdfText,
    setPdfText] =
    useState("");

  const [image,
    setImage] =
    useState(null);


  /* =====================================================
     GENERATION STATE
  ===================================================== */

  const [typingText,
    setTypingText] =
    useState("");

  const [stopGeneration,
  setStopGeneration] =
  useState(false);

const stopGenerationRef = useRef(false);


  /* =====================================================
     VOICE / ANALYSIS STATE
  ===================================================== */

  const [voiceEnabled,
    setVoiceEnabled] =
    useState(false);

  const [showAnalyzeMenu,
    setShowAnalyzeMenu] =
    useState(false);


  /* =====================================================
     YOUTUBE
  ===================================================== */

  const [showYouTubeSearch,
    setShowYouTubeSearch] =
    useState(false);

  const [youtubeQuery,
    setYoutubeQuery] =
    useState("");


  /* =====================================================
     WEBSITE
  ===================================================== */

  const [showWebsiteSearch,
    setShowWebsiteSearch] =
    useState(false);

  const [websiteUrl,
    setWebsiteUrl] =
    useState("");


  /* =====================================================
     CAMERA
  ===================================================== */

  const [showCamera,
  setShowCamera] =
  useState(false);
  /* =====================================================
     LANGUAGE
  ===================================================== */

  const [selectedLanguage,
    setSelectedLanguage] =
    useState("English");
const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);
  const languageOptions =
    languageGroups;


  const getLanguageCode = () => {

    for (
      const group
      of languageOptions
    ) {

      const found =
        group.options.find(
          (lang) =>
            lang.label ===
            selectedLanguage
        );

      if (found) {
        return found.value;
      }
    }

    return "en";
  };


  /* =====================================================
     REFS
  ===================================================== */

  const videoRef =
    useRef(null);

  const canvasRef =
    useRef(null);

  const documentUploadRef =
    useRef(null);

  const imageUploadRef =
    useRef(null);

  const messagesEndRef =
    useRef(null);

  const audioRef =
    useRef(null);
const voiceEnabledRef =
  useRef(false);

  /* =====================================================
     VOICE RECOGNITION
  ===================================================== */

  const {
    transcript,
    resetTranscript,
    listening,
  } =
    useSpeechRecognition();


  useEffect(() => {

    setInput(
      transcript
    );

  }, [transcript]);


  useEffect(() => {

    if (
      transcript.trim()
    ) {

      console.log(
        "Voice detected:",
        transcript
      );

    }

  }, [transcript]);


  useEffect(() => {

    if (
      !listening &&
      transcript.trim()
    ) {

      handleSend(
        transcript
      );

      resetTranscript();

    }

  }, [listening]);


  /* =====================================================
     AUTO SCROLL
  ===================================================== */
useEffect(() => {
  const messagesContainer = messagesEndRef.current?.parentElement;

  if (messagesContainer) {
    messagesContainer.scrollTo({
      top: messagesContainer.scrollHeight,
      behavior: "smooth",
    });
  }
}, [messages, loading]);


  /* =====================================================
     FIREBASE AUTH
  ===================================================== */

  
  /* =====================================================
     FIREBASE GOOGLE REDIRECT RESULT
  ===================================================== */

  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthStateChanged(
      auth,
      async (currentUser) => {

        if (!active) return;

        if (currentUser) {

          setUser(currentUser);
          setShowLogin(false);
          setAiConsent("checking");
          setShowAIConsent(false);

          await checkAIConsent(currentUser);

          if (!active) return;

          setLoggedIn(true);

          localStorage.setItem(
            "trulexityLoggedIn",
            "true"
          );

        } else {

          console.log("FIREBASE AUTH: No user");

setUser(null);
setAiConsent("signed-out");
setShowAIConsent(false);
setLoggedIn(false);
setShowLogin(true);

localStorage.removeItem("trulexityLoggedIn");

}
}
);

return () => {
  active = false;
  unsubscribe();
};

}, []);

  /* =====================================================
 CAMERA STREAM
===================================================== */

useEffect(() => {

  if (!showCamera)
    return;

  if (
    !navigator.mediaDevices ||
    !navigator.mediaDevices.getUserMedia
  ) {

    console.error(
      "Camera API not available"
    );

    return;
  }

  let cancelled = false;
  let currentStream = null;

  const startCamera = async () => {

    try {

      const stream =
        await navigator.mediaDevices.getUserMedia({
          video: true
        });

      currentStream = stream;

      if (cancelled) {

        stream
          .getTracks()
          .forEach((track) =>
            track.stop()
          );

        return;
      }

      if (videoRef.current) {

        videoRef.current.srcObject =
          stream;

        await videoRef.current
          .play()
          .catch(() => {});
      }

    } catch (error) {

      console.error(
        "Camera error:",
        error
      );

    }
  };

  startCamera();

  return () => {

    cancelled = true;

    if (currentStream) {

      currentStream
        .getTracks()
        .forEach((track) =>
          track.stop()
        );
    }

    if (videoRef.current) {

      videoRef.current.srcObject =
        null;
    }

  };

}, [
  showCamera
]);


/* =====================================================
 SWITCH CAMERA
===================================================== */

const switchCamera = async () => {

  try {

    if (
      !navigator.mediaDevices ||
      !navigator.mediaDevices.enumerateDevices
    ) {

      console.error(
        "Camera device enumeration not available"
      );

      return;
    }

    const devices =
      await navigator.mediaDevices.enumerateDevices();

    const videoDevices =
      devices.filter(
        (device) =>
          device.kind === "videoinput"
      );

    console.log(
      "AVAILABLE CAMERAS:",
      videoDevices
    );

    if (videoDevices.length <= 1) {

      alert(
        "Only one camera is available on this device."
      );

      return;
    }

    const video =
      videoRef.current;

    const currentStream =
      video?.srcObject;

    const currentTrack =
      currentStream
        ?.getVideoTracks?.()[0];

    const currentDeviceId =
      currentTrack
        ?.getSettings?.()
        ?.deviceId;

    let currentIndex =
      videoDevices.findIndex(
        (device) =>
          device.deviceId ===
          currentDeviceId
      );

    if (currentIndex < 0) {
      currentIndex = 0;
    }

    const nextIndex =
      (currentIndex + 1) %
      videoDevices.length;

    const nextDevice =
      videoDevices[nextIndex];

    console.log(
      "SWITCHING TO CAMERA:",
      nextDevice.label
    );

    if (currentStream) {

      currentStream
        .getTracks()
        .forEach((track) =>
          track.stop()
        );
    }

    const newStream =
      await navigator.mediaDevices.getUserMedia({
        video: {
          deviceId: {
            exact:
              nextDevice.deviceId
          }
        }
      });

    if (video) {

      video.srcObject =
        newStream;

      await video
        .play()
        .catch(() => {});
    }

  } catch (error) {

    console.error(
      "SWITCH CAMERA ERROR:",
      error
    );

  }

};


 /* =====================================================
   GOOGLE LOGIN
===================================================== */

const handleGoogleLogin = async () => {
  try {
    await signInWithPopup(
      auth,
      googleProvider
    );
     setShowLogin(false);
  } catch (error) {
    console.error(
      "GOOGLE LOGIN ERROR:",
      error
    );

    alert(
      "Google login failed: " +
      error.message
    );
  }
};


const handleAppleLogin = async () => {
  try {
    const provider =
      new OAuthProvider("apple.com");

    await signInWithPopup(
      auth,
      provider
    );
    setShowLogin(false);
  } catch (error) {
    console.error(
      "APPLE LOGIN ERROR:",
      error
    );

    alert(
      "Apple login failed: " +
      error.message
    );
  }
};
  /* =====================================================
     LOGOUT
  ===================================================== */

  const handleLogout =
  async () => {

    try {

      await signOut(
        auth
      );

      setLoggedIn(false);
      setShowLogin(true);
      localStorage.removeItem(
        "trulexityLoggedIn"
      );

      setUsername("");

      setPassword("");

    } catch (error) {

      console.error(
        "Logout error:",
        error
      );

    }

  };


  /* =====================================================
     SAVE CHAT TO CLOUD
  ===================================================== */

  const saveCurrentChat =
    async (
      updatedMessages
    ) => {

      if (!user)
        return;

      try {

        const savedChatId =
          await saveChatToCloud(
            user.uid,
            currentChatId,
            updatedMessages
          );

        if (
          savedChatId
        ) {

          setCurrentChatId(
            savedChatId
          );

        }

        const updatedChats =
          await loadUserChats(
            user.uid
          );

        setChats(
          updatedChats
        );

        setChatHistory(
          updatedChats.map(
            (chat) =>
              chat.messages
          )
        );

      } catch (error) {

        console.error(
          "Cloud chat save error:",
          error
        );

      }

    };


  /* =====================================================
     TEXT TO SPEECH
  ===================================================== */

  const speakText =
    async (text) => {

      try {

        if (
          !text ||
          !text.trim()
        ) {

          return;

        }


        /* Stop previous audio */

        if (
          audioRef.current
        ) {

          audioRef.current.pause();

          audioRef.current.currentTime =
            0;

          if (
            audioRef.current.src
          ) {

            URL.revokeObjectURL(
              audioRef.current.src
            );

          }

          audioRef.current =
            null;

        }


        /* Request TTS */

        const response =
  await fetchAI(
  "https://trulexity-api.onrender.com/generate-speech",
  {
              method: "POST",

              headers: {
                "Content-Type":
                  "application/json",

              },

              body:
                JSON.stringify({
                  text:
                    text.trim(),

                  voice:
                    selectedVoice,
                }),
            }
          );


        if (
          !response.ok
        ) {

          throw new Error(
            `TTS request failed: ${response.status}`
          );

        }


        const data =
          await response.json();


        if (
          !data.audioUrl
        ) {

          throw new Error(
            "No audio URL returned"
          );

        }


        /* Download complete audio */

        const secureAudioUrl =
  data.audioUrl.replace(
    /^http:\/\//i,
    "https://"
  );

const audioResponse =
  await fetch(
    secureAudioUrl
  );


        if (
          !audioResponse.ok
        ) {

          throw new Error(
            "Audio file download failed"
          );

        }


        const audioBlob =
          await audioResponse.blob();


        const audioUrl =
          URL.createObjectURL(
            audioBlob
          );


        const audio =
          new Audio(
            audioUrl
          );


        audioRef.current =
          audio;


        audio.onended =
          () => {

            URL.revokeObjectURL(
              audioUrl
            );

            if (
              audioRef.current ===
              audio
            ) {

              audioRef.current =
                null;

            }

          };


        audio.onerror =
          () => {

            console.error(
              "AUDIO PLAYBACK ERROR"
            );

            URL.revokeObjectURL(
              audioUrl
            );

            if (
              audioRef.current ===
              audio
            ) {

              audioRef.current =
                null;

            }

          };


        await audio.play();


      } catch (error) {

        console.error(
          "TTS Error:",
          error
        );

        alert(
          "Voice generation failed."
        );

      }

    };


  /* =====================================================
     CAMERA CAPTURE + ANALYSIS
  ===================================================== */

  const capturePhoto =
    async () => {

      const video =
        videoRef.current;

      const canvas =
        canvasRef.current;

      if (
        !video ||
        !canvas
      ) {

        return;

      }


      try {

        canvas.width =
          video.videoWidth;

        canvas.height =
          video.videoHeight;


        const ctx =
          canvas.getContext(
            "2d"
          );


        ctx.drawImage(
          video,
          0,
          0
        );


        const imageData =
          canvas.toDataURL(
            "image/jpeg",
            0.95
          );


        setImage(
          imageData
        );
setShowCamera(false);

        const userImageMessage = {
          role: "user",
          text:
            "📸 Captured Image",
          content:
            imageData,
        };


        const response =
          await fetchAI(
            "https://trulexity-api.onrender.com/analyze-image",
            {
              method: "POST",

              headers: {
                "Content-Type":
                  "application/json",
              },

              body:
                JSON.stringify({
                  image:
                    imageData,
                }),
            }
          );


        if (
          !response.ok
        ) {

          throw new Error(
            `Camera analysis failed: ${response.status}`
          );

        }


        const data =
          await response.json();


        let answer =
          data.answer ||
          "";


        /* PRODUCT PRICE RESULTS */

        if (
          data.type ===
            "product" &&
          Array.isArray(
            data.shoppingResults
          ) &&
          data.shoppingResults
            .length > 0
        ) {

          const results =
            data.shoppingResults;


          const numericPrices =
            results
              .map(
                (item) => {

                  if (
                    !item.price
                  )
                    return null;


                  const match =
                    String(
                      item.price
                    ).match(
                      /[\d,]+/
                    );


                  if (!match)
                    return null;


                  return Number(
                    match[0]
                      .replace(
                        /,/g,
                        ""
                      )
                  );

                }
              )
              .filter(
                (price) =>
                  Number.isFinite(
                    price
                  ) &&
                  price > 0
              );


          let priceRange =
            "";


          if (
            numericPrices.length >
            0
          ) {

            const minPrice =
              Math.min(
                ...numericPrices
              );

            const maxPrice =
              Math.max(
                ...numericPrices
              );


            priceRange =
              minPrice ===
              maxPrice

                ? `?${minPrice.toLocaleString(
                    "en-IN"
                  )}`

                : `?${minPrice.toLocaleString(
                    "en-IN"
                  )} – ?${maxPrice.toLocaleString(
                    "en-IN"
                  )}`;

          }


          const productName =
            data.product?.name ||
            data.productName ||
            "Product";


          const confidence =
            data.product?.confidence ||
            data.confidence ||
            "MEDIUM";


          const identification =
            data.product?.identification ||
            data.identification ||
            "";


          answer = `
🔎 What I found

${productName}

🆔 Identification

${identification}

🎯 Confidence

${confidence}

💰 Current Market Price

${priceRange || "Price unavailable"}

📝 Price Note

The exact model was not necessarily identified. The range below is based on matching products found in live shopping results.

🛍️ Matching Products

${results
  .map(
    (
      item,
      index
    ) =>
      `${index + 1}. ${
        item.title ||
        "Product"
      }
— ${
        item.price ||
        "Price unavailable"
      }
— ${
        item.source ||
        "Seller unavailable"
      }`
  )
  .join(
    "\n\n"
  )}
          `.trim();

        }


        /* QUESTION RESULT */

        if (
          data.type ===
          "question"
        ) {

          answer =
            data.answer ||
            "Unable to determine the answer.";

        }


        /* GENERAL IMAGE */

        if (
          data.type !==
            "product" &&
          data.type !==
            "question" &&
          !answer
        ) {

          answer =
            data.identification ||
            data.answer ||
            "Image analyzed successfully.";

        }


        setMessages(
          (prev) => [
            ...prev,

            userImageMessage,

            {
              role:
                "assistant",

              text:
                answer,
            },

          ]
        );


        setShowCamera(
          false
        );


      } catch (error) {

        console.error(
          "CAMERA ERROR:",
          error
        );

        alert(
          "Camera analysis failed. Please try again."
        );

      }

    };


  /* =====================================================
     PDF / DOCUMENT ANALYSIS
  ===================================================== */

  const handlePdfUpload =
    async (file) => {

      const formData =
        new FormData();

      formData.append(
        "file",
        file
      );


      try {

        const response =
          await fetchAI(
            "https://trulexity-api.onrender.com/analyze-document",
            {
              method: "POST",
              body: formData,
            }
          );


        const data =
          await response.json();


        if (
          !response.ok
        ) {

          throw new Error(
            data.error ||
            "Document analysis failed"
          );

        }


        setPdfText(
          data.documentText ||
          data.analysis ||
          ""
        );


        setMessages(
          (prev) => [

            ...prev,

            {
              role: "user",
              text:
                `📎 Uploaded: ${file.name}`,
            },

            {
              role:
                "assistant",

              text:
                data.analysis ||
                "Document analyzed successfully.",
            },

          ]
        );


        setShowAnalyzeMenu(
          false
        );


      } catch (error) {

        console.error(
          "DOCUMENT UPLOAD ERROR:",
          error
        );

        alert(
          "Document upload failed."
        );

      }

    };


  /* =====================================================
     VIDEO UPLOAD
  ===================================================== */

  const handleVideoUpload =
    async (file) => {

      const formData =
        new FormData();

      formData.append(
        "video",
        file
      );


      const lowerMessage =
        input.toLowerCase();


      if (
        lowerMessage.includes(
          "pdf"
        )
      ) {

        formData.append(
          "type",
          "pdf"
        );

      } else if (
        lowerMessage.includes(
          "word"
        ) ||
        lowerMessage.includes(
          "doc"
        )
      ) {

        formData.append(
          "type",
          "docx"
        );

      } else if (
        lowerMessage.includes(
          "excel"
        ) ||
        lowerMessage.includes(
          "xlsx"
        )
      ) {

        formData.append(
          "type",
          "xlsx"
        );

      } else if (
        lowerMessage.includes(
          "powerpoint"
        ) ||
        lowerMessage.includes(
          "ppt"
        )
      ) {

        formData.append(
          "type",
          "pptx"
        );

      }


      try {

        const response =
          await fetchAI(
            "https://trulexity-api.onrender.com/upload-video",
            {
              method: "POST",
              body: formData,
            }
          );


        const text =
          await response.text();


        const data =
          JSON.parse(
            text
          );


        setMessages(
          (prev) => [

            ...prev,

            {
              role:
                "assistant",

              text:
                data.summary,

              image:
                data.frameUrl ||
                null,

              document:
                data.document ||
                null,
            },

          ]
        );


        setShowAnalyzeMenu(
          false
        );


      } catch (error) {

        console.error(
          "VIDEO UPLOAD ERROR:",
          error
        );

        alert(
          "Video processing failed."
        );

      }

    };

/* =====================================================
   YOUTUBE ANALYSIS
===================================================== */

const handleYouTube =
  async (query) => {
    if (
      !query?.trim()
    )
      return;

    const trimmedQuery =
      query.trim();

    const urlMatch =
      trimmedQuery.match(
        /(?:youtube\.com\/watch\?v=|youtube\.com\/shorts\/|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/live\/)([A-Za-z0-9_-]{10,11})/
      );

    try {
      if (urlMatch) {
        const videoId =
          urlMatch[1];

        const youtubeUrl =
          `https://www.youtube.com/watch?v=${videoId}`;

        setShowYouTubeSearch(false);
        setYoutubeQuery("");

        const response =
          await fetchAI(
            "https://trulexity-api.onrender.com/analyze-youtube",
            {
              method: "POST",
              headers: {
                "Content-Type":
                  "application/json",
              },
              body:
                JSON.stringify({
                  url:
                    youtubeUrl,
                }),
            }
          );

        const data =
          await response.json();

        if (
          !data.success
        ) {
          alert(
            data.error ||
              "YouTube analysis failed."
          );
          return;
        }

        const analysisText =
          data.analysis ||
          "No analysis returned.";

        /* =========================================
           SHOW YOUTUBE AI ANALYSIS IN CHAT
        ========================================= */

        setMessages(
          (prev) => [
            ...prev,
            {
              role:
                "assistant",
              text:
                analysisText,
            },
          ]
        );

        /* =========================================
           AUTOMATIC YOUTUBE PDF
        ========================================= */

        try {
          await handleGenerateDocument(
            "pdf",
            analysisText
          );
        } catch (
          pdfError
        ) {
          console.error(
            "YOUTUBE AUTO PDF ERROR:",
            pdfError
          );
        }

        setShowYouTubeSearch(
          false
        );

        setYoutubeQuery(
          ""
        );

        return;
      }
    } catch (
      error
    ) {
      console.error(
        "YOUTUBE ERROR:",
        error
      );

      alert(
        "Unable to process YouTube."
      );
    }
  };
  /* =====================================================
     WEBSITE ANALYSIS
  ===================================================== */

  const handleWebsite =
    async (url) => {

      if (
        !url?.trim()
      )
        return;


      const websiteUrlValue =
        url.trim();


      try {

        const response =
          await fetchAI(
            "https://trulexity-api.onrender.com/analyze-website",
            {
              method: "POST",

              headers: {
                "Content-Type":
                  "application/json",
              },

              body:
                JSON.stringify({
                  url:
                    websiteUrlValue,
                }),
            }
          );


        const data =
          await response.json();


        if (
          !data.success
        ) {

          alert(
            data.error ||
            "Website analysis failed."
          );

          return;

        }


        setMessages(
          (prev) => [

            ...prev,

            {
              role:
                "user",

              text:
                `🌐 Website: ${websiteUrlValue}`,
            },

            {
              role:
                "assistant",

              text:
                data.analysis ||
                "No analysis returned.",
            },

          ]
        );


        setShowWebsiteSearch(
          false
        );

        setWebsiteUrl(
          ""
        );


      } catch (error) {

        console.error(
          "WEBSITE ERROR:",
          error
        );

        alert(
          "Unable to process website."
        );

      }

    };


  /* =====================================================
     AUDIO UPLOAD
  ===================================================== */

  const handleAudioUpload =
    async (file) => {

      try {

        const formData =
          new FormData();

        formData.append(
          "audio",
          file
        );


        const response =
          await fetchAI(
            "https://trulexity-api.onrender.com/upload-audio",
            {
              method: "POST",
              body: formData,
            }
          );


        const text =
          await response.text();


        const data =
          JSON.parse(
            text
          );


        setMessages(
          (prev) => [

            ...prev,

            {
              role:
                "assistant",

              text:
                data.summary,

              document:
                data.document ||
                null,
            },

          ]
        );


        setShowAnalyzeMenu(
          false
        );


      } catch (error) {

        console.error(
          "AUDIO UPLOAD ERROR:",
          error
        );

        alert(
          "Audio processing failed."
        );

      }

    };


  /* =====================================================
     FILE DROPZONE
  ===================================================== */

  const {
    getRootProps,
    getInputProps,
  } =
    useDropzone({

      accept: {

        "application/pdf":
          [".pdf"],

        "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
          [".docx"],

        "application/msword":
          [".doc"],

        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
          [".xlsx"],

        "application/vnd.ms-excel":
          [".xls"],

        "image/*":
          [],

      },


      onDrop:
        async (
          acceptedFiles
        ) => {

          const file =
            acceptedFiles[0];


          if (!file)
            return;


          try {

            if (

              file.type ===
                "application/pdf" ||

              file.name.endsWith(
                ".docx"
              ) ||

              file.name.endsWith(
                ".xlsx"
              ) ||

              file.name.endsWith(
                ".doc"
              ) ||

              file.name.endsWith(
                ".xls"
              )

            ) {

              const formData =
                new FormData();


              formData.append(
                "file",
                file
              );


              const response =
                await fetchAI(
                  "https://trulexity-api.onrender.com/analyze-document",
                  {
                    method:
                      "POST",

                    body:
                      formData,
                  }
                );


              const data =
                await response.json();


              if (
                data.analysis
              ) {

                setPdfText(
                  data.documentText
                );


                setMessages(
                  (prev) => [

                    ...prev,

                    {
                      role:
                        "user",

                      text:
                        `📎 Uploaded: ${file.name}`,
                    },

                    {
                      role:
                        "assistant",

                      text:
                        data.analysis,
                    },

                  ]
                );

              }


              return;

            }


            /* IMAGE UPLOAD */

            const imageFormData =
              new FormData();


            imageFormData.append(
              "image",
              file
            );

const currentUser = auth.currentUser;

if (!currentUser) {
  throw new Error("Please sign in first.");
}

const idToken = await currentUser.getIdToken();

const imageResponse = await fetch(
  "https://trulexity-api.onrender.com/upload-image",
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
    body: imageFormData,
  }
);

if (!imageResponse.ok) {
  throw new Error(
    `Image upload failed: ${imageResponse.status}`
  );
}

const imageData = await imageResponse.json();

const uploadedImageUrl = imageData.imageUrl;

if (!uploadedImageUrl) {
  throw new Error("Image URL was not returned by server");
}

setImage(uploadedImageUrl);

await handleSend(
  input?.trim() || "Analyze this image in detail.",
  uploadedImageUrl
);
          } catch (error) {
            console.error("FILE UPLOAD ERROR:", error);
            alert(error.message || "File upload failed.");
          }
        },
    });
  /* =====================================================
     LOGIN
  ===================================================== */

  const handleLogin =
    async () => {

      try {

        const response =
          await fetch(
            "https://trulexity-api.onrender.com/api/login",
            {
              method: "POST",

              headers: {
                "Content-Type":
                  "application/json",
              },

              body:
                JSON.stringify({
                  username,
                  password,
                }),
            }
          );


        const data =
          await response.json();


        if (
          response.ok
        ) {

          setLoggedIn(
            true
          );

          localStorage.setItem(
            "trulexityLoggedIn",
            "true"
          );

          setLoginError(
            ""
          );

        } else {

          setLoginError(
            data.message
          );

        }

      } catch (error) {

        setLoginError(
          "Network error"
        );

      }

    };


  /* =====================================================
     MAIN SEND FUNCTION
  ===================================================== */

  const handleSend =
    async (
      voiceText = null,
      imageUrlOverride = null
    ) => {

      const finalPrompt =
        typeof voiceText ===
        "string"

          ? voiceText

          : input;


      const conversationImageUrl =
        imageUrlOverride ||
        image ||
        [...messages]
          .reverse()
          .find(
            (msg) =>
              msg.image
          )?.image ||
        null;


      if (

        !finalPrompt?.trim() &&

        !pdfText &&

        !image &&

        !imageUrlOverride

      ) {

        return;

      }


      stopGenerationRef.current = false;

setStopGeneration(
  false
);


      const userMessage = {

        role:
          "user",

        text:
          conversationImageUrl

            ? `🖼️ Image Uploaded\n\n${finalPrompt}`

            : pdfText

              ? `📄 PDF Uploaded\n\n${finalPrompt}`

              : finalPrompt,

        image:
          conversationImageUrl ||
          null,

      };


      const updatedMessages = [

        ...messages,

        userMessage,

      ];


      setMessages(
        updatedMessages
      );

      setInput("");

      setLoading(
        true
      );


      /* =================================================
         DOCUMENT REQUEST DETECTION
      ================================================= */

      const promptLower =
        finalPrompt.toLowerCase();


      let requestedDocumentType =
        null;


      if (

        /\b(xlsx|excel|xl\s*sheet|spreadsheet)\b/
          .test(promptLower) &&

        /\b(create|make|generate|prepare|export|download|build)\b/
          .test(promptLower)

      ) {

        requestedDocumentType =
          "xlsx";

      }


      console.log(
        "REQUESTED DOCUMENT TYPE:",
        requestedDocumentType
      );

const currentUser = await new Promise((resolve) => {
  const unsubscribe = auth.onAuthStateChanged((user) => {
    unsubscribe();
    resolve(user);
  });
});

if (!currentUser) {
  alert("Please sign in to use Trulexity AI.");
  setLoading(false);
  return;
}

const idToken = await currentUser.getIdToken(true);
      try {

        const response = await fetchAI(
  `${AI_API}/ask`,
  {

              method:
                "POST",

              headers: {
  "Content-Type": "application/json",
  Authorization: `Bearer ${idToken}`,
},
              body:
                JSON.stringify({

                  message:
                    finalPrompt,

                  history:
                    updatedMessages,

                  language:
                    getLanguageCode(),

                  /*
                   * IMPORTANT:
                   *
                   * Web and Agent are now
                   * automatically available.
                   *
                   * The backend decides
                   * whether they are actually
                   * required.
                   */


                  agentMode:
                    true,

                  imageUrl:
                    conversationImageUrl,

                  imageUrls: [

                    imageUrlOverride ||
                      image,

                    ...updatedMessages
                      .filter(
                        (msg) =>
                          msg.image
                      )
                      .map(
                        (msg) =>
                          msg.image
                      )
                      .filter(
                        Boolean
                      ),

                  ],

                }),

            }
          );


        const data =
          await response.json();
if (data.code === "DAILY_LIMIT_REACHED") {
  setMessages((prev) => [
    ...prev,
    {
      role: "assistant",
      text: `⏳ Daily limit reached!\n\nYour ${data.planName} plan allows ${data.dailyLimit} requests per day. You have used ${data.used} requests.\n\nYour daily limit will reset at midnight (India time). Upgrade your plan to continue using Trulexity AI.`,
      upgradeRequired: true,
      planName: data.planName,
    },
  ]);

  setTypingText("");
  setLoading(false);
  return;
}

if (!response.ok) {
  throw new Error(data.error || `Server error: ${response.status}`);
}

        console.log(
          "SERVER RESPONSE:",
          data
        );


        console.log(
          "SOURCES:",
          data.sources
        );


        let currentText =
          "";


        /* =================================================
   STREAM / TYPE EFFECT
================================================= */

const replyText =
  data.reply ||
  data.answer ||
  data.response ||
  data.message ||
  data.result ||
  "";

console.log(
  "FINAL AI REPLY TEXT:",
  replyText
);
console.log(
  "STOP FLAG BEFORE TYPING:",
  stopGenerationRef.current
);
for (
  const char
  of replyText
) {

  if (
  stopGenerationRef.current
) {

  break;

}

  currentText +=
    char;

  setTypingText(
    currentText
  );

  await new Promise(
    (resolve) =>
      setTimeout(
        resolve,
        8
      )
  );

}

const finalMessages = [

  ...updatedMessages,

  {
    role:
      "assistant",

    text:
  (data.type === "image" || data.image || data.document?.endsWith(".png"))
    ? "Here is the image you requested!"
    : currentText
        .replace(
          /^Create a high-quality photorealistic image based on this request:.*$/gim,
          ""
        )
        .trim(),

    image:
      data.image ||
      (
        data.type ===
        "image"

          ? data.document

          : null
      ),

    document:
      data.document ||
      null,

    sources:
      data.sources ||
      [],

  },

];

setMessages(
  finalMessages
);
/* =================================================
   AUTOMATIC VOICE
================================================= */

if (
  voiceEnabledRef.current &&
  currentText.trim()
) {
  console.log(
    "🔊 AUTO VOICE: Speaking AI answer"
  );

  speakText(
    currentText
  );
}

        await saveCurrentChat(
          finalMessages
        );


        setTypingText("");


      } catch (error) {

        console.error(
          "SEND ERROR:",
          error
        );

        alert(
  error.message || "Unable to process your request. Please try again."
);

      }


      setLoading(
        false
      );

    };


  /* =====================================================
   DOCUMENT GENERATION
===================================================== */

const handleGenerateDocument =
  async (
    type,
    text
  ) => {

    const lastMessage =
      [...messages]
        .reverse()
        .find(
          (msg) =>
            msg.role ===
            "assistant"
        );


    const summary = (

      text ||

      lastMessage?.text ||

      lastMessage?.summary ||

      lastMessage?.content ||

      ""

    )

      .replace(
        /^\s*Quick Answer\s*/i,
        ""
      )

      .replace(
        /^\s*Quick Answer\s*/i,
        ""
      )

      .trim();


    try {

      const recommendations = `
• Verify important information using official sources.

• Review AI-generated content before making important decisions.

• Cross-check facts from multiple trusted sources.

• Continue monitoring this topic because information may change.
      `;


      const sources = [

        "https://news.google.com",

        "https://www.reuters.com",

        "https://apnews.com",

      ];


      const response =
        await fetchAI(
          "https://trulexity-api.onrender.com/generate-document",
          {
            method: "POST",

            headers: {
              "Content-Type":
                "application/json",
            },

            body:
              JSON.stringify({
                type,
                summary,
                analysis: "",
                recommendations,
                sources,
              }),
          }
        );


      const data =
        await response.json();


      if (!response.ok || !data.success) {
  console.error(
    "DOCUMENT GENERATION SERVER ERROR:",
    data.error || `HTTP ${response.status}`
  );

  alert(
    data.error ||
    `Document generation failed (${response.status})`
  );

  return;
}


     /* =================================================
   OPEN / DOWNLOAD GENERATED DOCUMENT
================================================= */

const url =
  data.document;

const officeTypes = [
  "docx",
  "pptx"
];

if (
  officeTypes.includes(
    type.toLowerCase()
  )
) {
  const officeViewerUrl =
    `https://view.officeapps.live.com/op/view.aspx?src=${encodeURIComponent(url)}`;

  window.location.href =
    officeViewerUrl;

  return;
}

/* PDF and other formats */

const link =
  document.createElement("a");

link.href = url;

link.download =
  data.document
    .split("/")
    .pop();

document.body.appendChild(
  link
);

link.click();

document.body.removeChild(
  link
);
      } catch (error) {

        console.error(
          "DOCUMENT GENERATION ERROR:",
          error
        );

        alert(
          "Server error"
        );

      }

    };


  // PUBLIC WEBSITE PAGES — for AdSense review
  const publicPath =
  window.location.pathname.replace(/\/+$/, "").toLowerCase() || "/";

  const publicPages = {
      
"/": {
  title: "Trulexity Global AI – Practical Artificial Intelligence for Everyday Work",
  paragraphs: [
    "Welcome to Trulexity Global AI Technologies. This platform brings together artificial intelligence tools designed to help individuals and businesses with everyday information and productivity tasks.",

    "What can you do with Trulexity? Users can ask questions, explore topics, draft written content, summarize information and get assistance with research and everyday problem solving.",

    "AI chat and question answering: An AI assistant can help explain concepts, organize ideas, answer general questions and provide step-by-step guidance. Clear questions and relevant context can help produce more useful responses.",

    "Writing and content assistance: AI writing tools can help users prepare outlines, improve wording, draft professional messages and organize written material. Users should review and edit generated content before publishing or sharing it.",

    "Document analysis: When document upload is available, users can provide supported files and ask questions about their contents. AI-generated summaries should always be checked against the original document, especially when accuracy is important.",

    "Image understanding and creation: Supported image features can help users explore visual content, ask questions about an image or create new visual concepts from text descriptions. Generated images may not always represent real-world facts.",

    "Voice interaction: Voice-based features can provide another way to interact with AI where supported by the device and application. Users should review important spoken or transcribed information just as they would written responses.",

    "Multilingual assistance: Trulexity aims to make AI interaction accessible to users with different language preferences. The quality and availability of language support can vary by feature.",

    "How to get better results: Describe the task clearly, include relevant background information, mention the format you want and ask follow-up questions when an answer needs clarification.",

    "Accuracy and responsible use: Artificial intelligence can generate incorrect, incomplete or outdated information. Verify important claims using reliable sources. Do not rely solely on AI for medical, legal, financial or emergency decisions.",

    "Privacy and security: Avoid entering passwords, payment details or unnecessary sensitive personal information into AI prompts. Review the Privacy Policy to understand how information is handled when using the platform.",

    "Explore the platform: Visit our AI Guides for educational information, About page to learn about Trulexity, and Contact Us page for questions or support.",

    "Trulexity is continually developed to improve usability, reliability and access to practical AI capabilities. Feature availability may change as the platform evolves."
  ]
},

    
"/guides": {
  title: "Practical AI Guides – Learn to Use Artificial Intelligence",
  paragraphs: [
    "Welcome to the Trulexity AI Learning Center. This resource provides practical introductions to artificial intelligence, AI chatbots, prompt writing, document analysis, image understanding, productivity and responsible AI use.",

    "1. What Is Artificial Intelligence? Artificial intelligence is a field of computing focused on systems that perform tasks commonly associated with human intelligence. These tasks include recognizing patterns, understanding language, analyzing images and generating content. AI systems use different methods and models depending on the task.",

    "2. How Do AI Chatbots Work? AI chatbots receive a user's message, process the language and generate a response based on patterns learned during training and the context provided. A chatbot may produce incorrect information, so important facts should be checked against reliable sources.",

    "3. How to Write Better AI Prompts: Start by stating your goal clearly. Add relevant background information, explain who the response is for, specify the format you want and mention any limits. For example, instead of writing 'write an email', ask 'Write a polite email to my manager requesting two days of leave, using a professional tone.'",

    "4. How to Analyze Documents with AI: First, check that your file is readable and supported by the tool. Upload the document and ask a specific question, such as 'Summarize the main findings' or 'List the important dates.' Compare the response with the original document, especially when reviewing figures, contracts or technical information.",

    "5. How to Use AI for Writing: Identify the type of content you need, such as a report, email, resume or article. Provide the intended audience, tone, length and important details. Review the draft for accuracy, originality, clarity and suitability before publishing or sending it.",

    "6. How AI Image Generation Works: Image-generation systems use written descriptions called prompts to create visual content. Describe the subject, setting, composition, lighting and desired style. Review the generated result and refine the prompt if the output does not match your intention. Make sure you have the rights to use any reference material you provide.",

    "7. How to Use AI for Everyday Productivity: AI can help organize ideas, prepare study notes, explain unfamiliar topics, draft schedules and structure project tasks. Give the system enough context to understand your objective, then review its suggestions before acting on them.",

    "8. How to Check AI-Generated Information: Identify claims that need verification. Compare them with official documentation, reputable publications or primary sources. Check dates, figures, names and references. Do not treat an AI-generated answer as proof that a claim is true.",

    "9. Protecting Your Privacy When Using AI: Do not upload passwords, banking credentials, private identification documents or confidential business information unless you understand the service's data handling and have permission to share it. Review privacy settings and the policies of any third-party services involved.",

    "10. Responsible Use of Artificial Intelligence: AI should support human judgment, not replace it in important decisions. Check generated material for errors, bias and misleading statements. Obtain qualified professional guidance for medical, legal and financial matters.",

    "About these guides: This learning resource is published by Trulexity Global AI Technologies for general educational purposes. Features and availability may vary. We aim to improve these guides as technology and user needs evolve."
  ]
},

    
"/about": {
  title: "About Trulexity Global AI Technologies",
  paragraphs: [
    "Trulexity Global AI Technologies is a technology initiative focused on making artificial intelligence more accessible, practical and useful for individuals and businesses.",

    "Our mission is to bring useful AI-powered capabilities together in one platform and make it easier for people to explore information, understand topics and complete everyday tasks.",

    "Our platform provides AI assistance for general questions, research, writing, document analysis, image understanding, creative work and productivity. Feature availability may vary depending on the service and device.",

    "We aim to provide a simple and user-friendly experience. Users can interact with supported AI features through text and other available input methods.",

    "We believe AI should be used responsibly. AI-generated information can be inaccurate, incomplete or outdated. Users should verify important information and exercise their own judgment before taking action.",

    "Privacy and transparency are important to us. We encourage users to review our Privacy Policy to understand how information is collected, processed, stored and shared when using Trulexity services.",

    "Trulexity continues to evolve as technology develops. We work to improve platform usability, reliability, feature quality and the overall user experience.",

    "For questions, feedback, technical support or business enquiries, please visit our Contact Us page."
  ]
},

    "/contact": {
      title: "Contact Us",
      paragraphs: [
        "We welcome questions, feedback and enquiries about Trulexity Global AI Technologies and its services.",
        "For technical support, please describe the issue you are experiencing and include relevant details so we can understand your request.",
        "For business enquiries, partnerships or general information about Trulexity, please contact us using the email address below.",
        "Email: trulexityreview@gmail.com",
        "Please do not include passwords, payment card details or other sensitive information in your email."
      ]
    },
   


"/privacy": {
  title: "Privacy Policy",
  paragraphs: [
    "Trulexity Global AI Technologies respects user privacy. This Privacy Policy explains what personal information we collect, how we collect it, why we use it, which third parties receive it, how it is protected and retained, and how users can exercise their privacy choices. By using optional AI features, users can review and control third-party AI data sharing through the in-app Privacy & AI Consent settings.",

    "Information we collect and how we collect it: We collect information that users provide when registering, signing in, entering prompts, sending messages, uploading files, using AI features, contacting support, or granting device permissions. This may include account identifiers, email address, prompts, chat messages, chat history, images, documents, audio, video, transcripts, website URLs, website content, and technical or diagnostic information. Some technical information may be collected automatically when users access the service.",

    "Account and chat storage: Trulexity uses Firebase authentication and cloud services to support user accounts and chat history. Information may be stored locally on the user's device and in cloud storage systems used by Trulexity, depending on the feature being used.",

    "How we use information: We use collected information to authenticate users, provide AI responses, analyze uploaded content, generate documents and media, maintain chat history, provide requested services, improve reliability, prevent misuse, troubleshoot errors, provide customer support, and comply with legal obligations.",

    "Third-party AI processing and recipients: Trulexity uses OpenAI services and Google Gemini services to provide selected AI features. When a user requests a feature powered by one of these providers, the information needed to fulfil that request may be transmitted to the applicable provider. This may include the user's prompt, relevant conversation context, uploaded images, documents, audio and video content, extracted transcripts, website URLs and content, and text submitted for speech generation. The applicable recipient is OpenAI when an OpenAI-powered feature is used, or Google when a Google Gemini-powered feature is used. This information may contain personal information that the user includes in their request or uploaded content.",

    "Purpose of third-party processing: Information is shared with AI providers only as needed to process the requested feature and return the requested output. Each provider processes information under its applicable service terms and privacy policy. Provider retention and data-use practices may depend on the service, account configuration, and applicable terms.",

    "Other service providers: Trulexity may use service providers for authentication, cloud infrastructure, payment processing, hosting, security, analytics, and technical operations. These providers may process information as necessary to provide their services, subject to applicable agreements and legal requirements.",

    "Consent and user choice: Before personal information is shared with third-party AI providers through consent-protected features, Trulexity presents an in-app disclosure explaining the types of information that may be sent, the relevant providers, and the purpose of processing. Users must actively select Accept and continue before these AI features can process their information through the applicable providers. Users may decline or decide later. Declining disables affected AI features. Users can withdraw their permission later through Privacy & AI Consent settings. Withdrawal prevents future sharing through affected features, but does not automatically delete information already processed by a provider.",

    "Data retention: Trulexity retains information for as long as necessary to provide the service, maintain accounts and chat history, meet operational requirements, resolve disputes, enforce agreements, and comply with applicable laws. Actual retention periods may vary depending on the type of information, service provider, and legal requirements.",

    "Data deletion: Users may request deletion of their account information and associated data by contacting trulexityreview@gmail.com. We will review and process requests in accordance with applicable laws and our operational requirements. Some information may remain temporarily in backups or be retained where legally required.",

    "Withdrawal of AI consent: Users may withdraw third-party AI processing consent through the Privacy & AI Consent settings or by contacting us. Withdrawal prevents future processing through affected AI features where applicable. It does not automatically delete information previously processed by third-party providers.",

    "Data security: We use reasonable technical and organizational measures to protect information against unauthorized access, loss, misuse, alteration, or disclosure. We require appropriate protections from service providers through applicable agreements where required. However, no internet transmission or electronic storage system can be guaranteed completely secure.",

    "Children's privacy: Trulexity is not intended to knowingly collect personal information from children in violation of applicable laws. Parents or guardians may contact us if they believe a child has provided personal information without appropriate authorization.",

    "International processing: Some service providers may process information on servers located outside the user's country. Where applicable, such processing is subject to relevant legal requirements and provider privacy policies.",

    "Policy updates: We may update this Privacy Policy when our services, technology, or legal requirements change. Updated versions will be published on this page with an appropriate revision date.",
    "Advertising and cookies: Trulexity may display advertisements through Google AdSense and other advertising partners. Google and its partners may use cookies, web beacons, IP addresses and similar technologies to serve, measure and personalize advertisements. Users can manage personalized advertising preferences through Google Ads Settings at https://adssettings.google.com/. For information about how Google uses data on partner websites, visit https://policies.google.com/technologies/partner-sites.",
    "Contact: For privacy questions, account deletion requests, or data-related concerns, contact trulexityreview@gmail.com."
  ]
},

"/terms": {
  title: "Terms of Service",
  paragraphs: [
    "Welcome to Trulexity Global AI Technologies. By accessing or using Trulexity, you agree to these Terms of Service. If you do not agree, please do not use the service.",
    "Service description: Trulexity provides AI-powered tools and features that may include information assistance, research, writing, content creation, document analysis and productivity support. Available features may vary by platform and subscription plan.",
    "Accounts and security: You are responsible for providing accurate account information, maintaining the security of your sign-in credentials and activity carried out through your account. Please notify us if you believe your account has been accessed without authorization.",
    "Responsible use: You must use Trulexity lawfully and responsibly. Do not attempt to disrupt the service, bypass usage restrictions, access systems without authorization, distribute harmful content or use the platform for unlawful activities.",
    "AI-generated information: AI responses may be inaccurate, incomplete, misleading or outdated. Trulexity does not guarantee that generated information is correct. You should independently verify important information and obtain qualified professional advice where appropriate before making significant decisions.",
    "User content: You are responsible for the prompts, files, documents and other content you submit. You should have the necessary rights and permissions to provide that content and must not use the service to violate another person's rights.",
    "Subscriptions and payments: Certain features may require a paid subscription. Prices, plan limits, billing periods and available features will be presented during purchase. Subscription payments and renewals are subject to the applicable payment provider terms and the information shown at checkout.",
    "Availability and changes: We may update, modify, suspend or discontinue features to maintain or improve the service, comply with legal requirements or address technical and security issues.",
    "Third-party services: Some features may rely on external providers. Their services may be governed by separate terms and privacy policies.",
    "Limitation: To the extent permitted by applicable law, Trulexity is not responsible for decisions made solely on the basis of AI-generated information or for interruptions caused by circumstances beyond our reasonable control.",
    "Changes to these terms: We may update these Terms of Service from time to time. Updated terms will be published on this page.",
    "Contact: For questions about these terms, contact trulexityreview@gmail.com."
  ]
}
};


  const publicPage = publicPages[publicPath];

  if (publicPage) {
    return (
      <div style={{
        minHeight: "100vh",
        background: "#f7f9fc",
        color: "#172033",
        fontFamily: "Arial, sans-serif",
        padding: "24px",
        boxSizing: "border-box"
      }}>
        <header style={{
          maxWidth: "850px",
          margin: "0 auto",
          paddingBottom: "20px",
          borderBottom: "1px solid #dce3ed"
        }}>
          <a href="/" style={{
            color: "#1565C0",
            fontWeight: "bold",
            fontSize: "22px",
            textDecoration: "none"
          }}>
            Trulexity Global AI
          </a>
          <nav style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "16px",
            marginTop: "18px"
          }}>
            <a href="/about">About Us</a>
            <a href="/guides">AI Guides</a>
            <a href="/contact">Contact Us</a>
            <a href="/privacy">Privacy Policy</a>
            <a href="/terms">Terms of Service</a>
          </nav>
        </header>

        <main style={{
          maxWidth: "850px",
          margin: "40px auto",
          lineHeight: 1.8,
          minHeight: "50vh"
        }}>
          <h1>{publicPage.title}</h1>
          {publicPage.paragraphs.map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
          {publicPath === "/" && (
  <p style={{ marginTop: "30px" }}>
    <a href="/app" style={{
      display: "inline-block",
      padding: "12px 24px",
      background: "#1565C0",
      color: "#fff",
      borderRadius: "8px",
      textDecoration: "none",
      fontWeight: "bold"
    }}>
      Open Trulexity AI
    </a>
  </p>
)}
        </main>

        <footer style={{
          maxWidth: "850px",
          margin: "0 auto",
          paddingTop: "20px",
          borderTop: "1px solid #dce3ed",
          fontSize: "14px"
        }}>
          © {new Date().getFullYear()} Trulexity Global AI Technologies
        </footer>
      </div>
    );
  }
  /* =====================================================
     LOGIN SCREEN
  ===================================================== */

  if (showLogin) {

    return (

      <div
        style={{

          minHeight:
            "100vh",

          display:
            "flex",

          justifyContent:
            "center",

          alignItems:
            "center",

          flexDirection:
            "column",

          background:
            "#050b1f",

          color:
            "#fff",

        }}
      >

        <h1>
          TRULEXITY GLOBAL AI
        </h1>


        <p
          style={{
            marginBottom:
              "25px",
          }}
        >
          Sign in to continue
        </p>


        <button
          onClick={
            handleGoogleLogin
          }
          style={{

            padding:
              "12px 25px",

            fontSize:
              "16px",

            cursor:
              "pointer",

            borderRadius:
              "8px",

            border:
              "none",

          }}
        >

          🔵 Continue with Google

        </button>
<button
  onClick={handleAppleLogin}
  style={{
    padding: "12px 25px",
    fontSize: "16px",
    cursor: "pointer",
    borderRadius: "8px",
    border: "none",
    marginTop: "12px"
  }}
>
   Continue with Apple
</button>
      </div>

    );

  }


  /* =====================================================
     MAIN APPLICATION UI
  ===================================================== */

  return (

    <>


{showAIConsent && user && (
  <div
    role="dialog"
    aria-modal="true"
    aria-labelledby="ai-consent-title"
    style={{
      position: "fixed",
      inset: 0,
      zIndex: 100000,
      background: "rgba(8, 15, 30, 0.78)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: 18
    }}
  >
    <div
      style={{
        width: "100%",
        maxWidth: 540,
        maxHeight: "90vh",
        overflowY: "auto",
        background: "#fff",
        color: "#172033",
        borderRadius: 18,
        padding: 24,
        boxShadow: "0 20px 70px rgba(0,0,0,.35)"
      }}
    >
      <h2 id="ai-consent-title" style={{ marginTop: 0 }}>
        Your data and third-party AI
      </h2>

      <p>
        Trulexity uses third-party AI services to provide chat,
        image, document, audio, video, website and speech features.
        Before using these features, please choose whether to share
        the information needed to process your request.
      </p>

      <p>
        <strong>Who receives it:</strong> OpenAI and Google Gemini.
      </p>

      <p>
        <strong>What may be sent:</strong> Your prompts and relevant
        chat context, uploaded images and documents, audio/video
        content or transcripts, website URLs and page content, and
        text submitted for speech generation.
      </p>

      <p>
        <strong>Purpose:</strong> To analyze your request and generate
        the AI response or output you requested. Providers process
        data under their applicable terms and privacy policies.
      </p>

      <p>
        <strong>Your choice:</strong> Accepting enables AI features
        that use these providers. Declining disables those features.
        You can change your choice later in Privacy & AI Consent.
      </p>

      <p style={{ fontSize: 13, color: "#526071" }}>
        Read our{" "}
        <a href="/privacy" target="_blank" rel="noreferrer">
          Privacy Policy
        </a>{" "}
        for details about collection, use, retention and deletion.
      </p>

      <div
        style={{
          display: "flex",
          gap: 10,
          flexWrap: "wrap",
          marginTop: 20
        }}
      >
        <button
          type="button"
          disabled={aiConsentBusy}
          onClick={acceptAIConsent}
          style={{
            background: "#1565C0",
            color: "#fff",
            border: 0,
            borderRadius: 9,
            padding: "12px 18px",
            fontWeight: 700,
            cursor: "pointer"
          }}
        >
          {aiConsentBusy ? "Saving..." : "Accept and continue"}
        </button>

        <button
          type="button"
          disabled={aiConsentBusy}
          onClick={declineAIConsent}
          style={{
            background: "#eef2f7",
            color: "#172033",
            border: "1px solid #cbd5e1",
            borderRadius: 9,
            padding: "12px 18px",
            cursor: "pointer"
          }}
        >
          Decline
        </button>

        <button
          type="button"
          disabled={aiConsentBusy}
          onClick={deferAIConsent}
          style={{
            background: "#fff",
            color: "#172033",
            border: "1px solid #cbd5e1",
            borderRadius: 9,
            padding: "12px 18px",
            cursor: "pointer"
          }}
        >
          Decide later
        </button>
      </div>
    </div>
  </div>
)}

      {/* ================================================
          ANALYZE MENU
      ================================================= */}

      {showAnalyzeMenu && (

        <div
          className="analyze-overlay"
        >

          <div
            className="analyze-menu"
          >

            <h2>
              🔍 Analyze Anything
            </h2>


            <button
  type="button"
  onClick={() =>
    documentUploadRef.current?.click()
  }
>
  📄 Document
</button>


            <button
              type="button"
              onClick={() =>
                imageUploadRef.current?.click()
              }
            >
              🖼️ Image
            </button>


            <button
              onClick={() => {

                setShowAnalyzeMenu(
                  false
                );

                setShowCamera(
                  true
                );

              }}
            >
              📷 Live Camera
            </button>


            <button
              onClick={() =>
                document
                  .getElementById(
                    "videoUpload"
                  )
                  ?.click()
              }
            >
              🎥 Video
            </button>


            <button
              onClick={() =>
                document
                  .getElementById(
                    "audioUpload"
                  )
                  ?.click()
              }
            >
              🎵 Audio
            </button>


            <button
              onClick={() => {

                setShowAnalyzeMenu(
                  false
                );

                setShowYouTubeSearch(
                  true
                );

              }}
            >
              ▶️ YouTube
            </button>


            <button
              onClick={() => {

                setShowAnalyzeMenu(
                  false
                );

                setShowWebsiteSearch(
                  true
                );

              }}
            >
              🌐 Website
            </button>


            <button
              onClick={() =>
                setShowAnalyzeMenu(
                  false
                )
              }
            >
               Cancel
            </button>


            {/* DOCUMENT INPUT */}

            <input
              ref={
                documentUploadRef
              }

              id="documentUpload"

              type="file"

              accept=".pdf,.doc,.docx,.xls,.xlsx"

              style={{
                display:
                  "none",
              }}

              onChange={
                async (e) => {

                  const file =
                    e.target.files?.[0];

                  if (!file)
  return;

setShowAnalyzeMenu(false);

try {
  await handlePdfUpload(
    file
  );

  setShowAnalyzeMenu(
    false
  );

                  } catch (error) {

                    console.error(
                      "DOCUMENT UPLOAD ERROR:",
                      error
                    );

                    alert(
                      "Document upload failed."
                    );

                  }


                  e.target.value =
                    "";

                }
              }

            />


            {/* VIDEO INPUT */}

            <input
              id="videoUpload"

              type="file"

              accept="video/*"

              style={{
                display:
                  "none",
              }}

              onChange={
                (e) => {

                  if (
                    e.target.files?.[0]
                  ) {
setShowAnalyzeMenu(false);
                    handleVideoUpload(
                      e.target.files[0]
                    );

                  }

                }
              }

            />


            {/* IMAGE INPUT */}

            <input
              ref={
                imageUploadRef
              }

              id="imageUpload"

              type="file"

              accept="image/*"

              style={{
                display:
                  "none",
              }}

              onChange={
                async (e) => {

                  const file =
                    e.target.files?.[0];

                  if (!file)
                    return;
setShowAnalyzeMenu(false);

                  try {

                    const formData =
                      new FormData();

                    formData.append(
                      "image",
                      file
                    );


                    const currentUser = auth.currentUser;

if (!currentUser) {
  throw new Error("Please sign in first.");
}

const idToken = await currentUser.getIdToken();

const imageResponse = await fetch(
  "https://trulexity-api.onrender.com/upload-image",
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
    body: formData,
  }
);

if (!imageResponse.ok) {
  throw new Error(
    `Image upload failed: ${imageResponse.status}`
  );
}


                    


                    const data =
  await imageResponse.json();


                    setImage(
                      data.imageUrl
                    );


                    setMessages(
                      (prev) => [

                        ...prev,

                        {

                          role:
                            "user",

                          text:
                            `🖼️ Image Uploaded: ${file.name}`,

                          image:
                            data.imageUrl,

                        },

                      ]
                    );


                    setShowAnalyzeMenu(
                      false
                    );


                    await handleSend(

                      "Analyze this image in detail. Describe what you see, identify important objects, read visible text, and give me a clear summary.",

                      data.imageUrl

                    );


                  } catch (error) {

                    console.error(
                      "IMAGE UPLOAD ERROR:",
                      error
                    );

                    alert(
                      "Image upload failed."
                    );

                  }


                  e.target.value =
                    "";

                }
              }

            />


            {/* AUDIO INPUT */}

            <input
              id="audioUpload"

              type="file"

              accept="audio/*"

              style={{
                display:
                  "none",
              }}

              onChange={
                (e) => {

                  if (
                    e.target.files?.[0]
                  ) {
setShowAnalyzeMenu(false);
                    handleAudioUpload(
                      e.target.files[0]
                    );

                  }

                }
              }

            />

          </div>

        </div>

      )}


      {/* ================================================
          YOUTUBE SEARCH
      ================================================= */}

      {showYouTubeSearch && (

        <div
          className="analyze-overlay"
        >

          <div
            className="analyze-menu"
          >

            <h2>
              ▶️ YouTube
            </h2>


            <p
              style={{
                color:
                  "#ccc",

                textAlign:
                  "center",

                marginBottom:
                  "15px",

                fontSize:
                  "14px",
              }}
            >
              Search YouTube or paste a YouTube video URL
            </p>


            <input
              type="text"

              placeholder="🔎 Search YouTube videos..."

              value={
                youtubeQuery
              }

              onChange={
                (e) => {

                  const value =
                    e.target.value;

                  setYoutubeQuery(
                    value
                  );

                }
              }

            />


            <button
              onClick={
                async () => {

                  const value =
                    youtubeQuery.trim();


                  if (!value)
                    return;


                  if (

                    value.includes(
                      "youtube.com/watch"
                    ) ||

                    value.includes(
                      "youtu.be/"
                    )

                  ) {

                    await handleYouTube(
                      value
                    );

                    return;

                  }


                  window.open(

                    `https://www.youtube.com/results?search_query=${encodeURIComponent(
                      value
                    )}`,

                    "_blank"

                  );

                }
              }
            >
              🔎 Search YouTube
            </button>


            {youtubeQuery.trim() && (

              <div
                style={{

                  marginTop:
                    "20px",

                  padding:
                    "15px",

                  background:
                    "#1a1a1a",

                  borderRadius:
                    "10px",

                  color:
                    "#fff",

                }}
              >

                <h3>
                  👁️ Search Preview
                </h3>


                <p>

                  Search YouTube for:

                  <br />

                  <strong>
                    {youtubeQuery}
                  </strong>

                </p>


                <button
                  onClick={() =>
                    window.open(

                      `https://www.youtube.com/results?search_query=${encodeURIComponent(
                        youtubeQuery
                      )}`,

                      "_blank"

                    )
                  }
                >
                   Open YouTube
                </button>

              </div>

            )}


            <button
              onClick={() =>
                setShowYouTubeSearch(
                  false
                )
              }
            >
               Cancel
            </button>

          </div>

        </div>

      )}


      {/* ================================================
          WEBSITE SEARCH
      ================================================= */}

      {showWebsiteSearch && (

        <div
          className="analyze-overlay"
        >

          <div
            className="analyze-menu"
          >

            <h2>
              🌐 Website
            </h2>


            <p
              style={{
                color:
                  "#ccc",

                textAlign:
                  "center",

                marginBottom:
                  "15px",

                fontSize:
                  "14px",
              }}
            >
              Enter a website URL to analyze
            </p>


            <input
  type="text"
  value={websiteUrl}
  onChange={(e) => setWebsiteUrl(e.target.value)}
  placeholder="https://example.com"
  style={{
    width: "100%",
    padding: "12px",
    marginBottom: "12px",
    borderRadius: "8px",
    border: "1px solid #555",
    background: "#111827",
    color: "#fff",
    boxSizing: "border-box"
  }}
/>


            <button
              onClick={() =>
                handleWebsite(
                  websiteUrl
                )
              }
            >
              🌐 Analyze Website
            </button>


            <button
              onClick={() => {

                setShowWebsiteSearch(
                  false
                );

                setWebsiteUrl(
                  ""
                );

              }}
            >
               Cancel
            </button>

          </div>

        </div>

      )}


      {/* ================================================
          MAIN APP
      ================================================= */}

      <div
        className="app"
      >


        {/* ==============================================
            SIDEBAR
        =============================================== */}
{sidebarOpen && (
  <div
    className="sidebar-overlay"
    onClick={() => setSidebarOpen(false)}
  />
)}
        <div
          className={`sidebar ${
            sidebarOpen
              ? "sidebar-open"
              : "sidebar-closed"
          }`}
        >

          <div
            className="logo"
          >

            <div className="logo-icon">
  <img
    src="/logo192.png"
    alt="Trulexity"
  />
</div>


            <div
              className="logo-text"
            >

              <h2>
                TRULEXITY
              </h2>

              <p>
                GLOBAL AI
              </p>

            </div>

          </div>


          {/* NEW CHAT */}

          <button
            className="new-chat"

            onClick={() => {

              setSidebarOpen(
                false
              );


              if (
                audioRef.current
              ) {

                audioRef.current.pause();

                audioRef.current.currentTime =
                  0;

                audioRef.current =
                  null;

              }


              setMessages([]);

setInput("");

setPdfText("");

setImage(null);

setTypingText("");

setLoading(false);

stopGenerationRef.current = true;

setStopGeneration(true);

resetTranscript();

localStorage.removeItem(
  "current-chat"
);

setCurrentChatId(
  `chat-${Date.now()}`
);

            }}
          >

            <FiPlus />

            New Chat

          </button>
          
          {/* UPGRADE PLANS */}
          <button
            className="new-chat"
            onClick={() => {
              setShowPricing(true);
              setSidebarOpen(false);
            }}
          >
            💎 Upgrade Plans
          </button>


{/* AI PRIVACY SETTINGS */}
{user && (
  <button
    className="new-chat"
    onClick={async () => {
      if (aiConsent === "accepted") {
        const confirmed = window.confirm(
          "Withdraw permission for Trulexity to send your content to OpenAI and Google Gemini?"
        );

        if (confirmed) {
          try {
            await revokeAIConsent();
            setSidebarOpen(false);
          } catch (error) {
            alert(error.message);
          }
        }
      } else {
        setShowAIConsent(true);
        setSidebarOpen(false);
      }
    }}
  >
    🔒 Privacy & AI Consent
  </button>
)}

          {/* SEARCH */}

          <input
            type="text"

            placeholder="Search chats..."

            value={
              searchTerm
            }

            onChange={
              (e) =>
                setSearchTerm(
                  e.target.value
                )
            }

          />


          <p
            className="chat-title"
          >
            CLOUD CHATS
          </p>


          <div
            className="chat-list"
          >

            {chats &&

              chats

                .filter(
                  (chat) =>

                    Array.isArray(
                      chat.messages
                    ) &&

                    chat.messages.some(
                      (msg) =>

                        msg.text
                          ?.toLowerCase()
                          .includes(
                            searchTerm.toLowerCase()
                          )

                    )

                )

                .map(
                  (
                    chat,
                    index
                  ) => (

                    <div

                      key={
                        index
                      }

                      className="chat-item"

                      onClick={() => {

                        const restoredMessages =
                          Array.isArray(
                            chat.messages
                          )

                            ? chat.messages

                            : [];


                        setMessages(
                          restoredMessages
                        );


                        const restoredImage =
                          [
                            ...restoredMessages,
                          ]

                            .reverse()

                            .find(
                              (msg) =>
                                msg.image
                            )
                            ?.image ||
                          null;


                        setImage(
                          restoredImage
                        );


                        localStorage.setItem(
                          "current-chat",
                          JSON.stringify(
                            chat
                          )
                        );


                        setSidebarOpen(
                          false
                        );

                      }}

                    >

                      {
                        chat
                          .messages?.[0]
                          ?.text
                          ?.slice(
                            0,
                            25
                          )
                      }

                    </div>

                  )
                )

            }

          </div>

        </div>


        {/* ==============================================
            MAIN CONTENT
        =============================================== */}

        <div
          className="main"
        >


          {/* PRICING PLANS */}
          {showPricing && (
            <div
  style={{
    padding: "24px 16px 100px",
    width: "100%",
    maxWidth: "1200px",
    margin: "0 auto",
    color: "#e2e8f0",
    boxSizing: "border-box",
    flex: "1 1 auto",
    minHeight: "0",
    overflowY: "auto",
    overflowX: "hidden",
    WebkitOverflowScrolling: "touch",
  }}
>
              <button
                onClick={() => setShowPricing(false)}
                style={{ marginBottom: "20px" }}
              >
                ← Back to Chat
              </button>
<div
  style={{
    textAlign: "center",
    fontSize: "20px",
    fontWeight: "800",
    letterSpacing: "1px",
    color: "#29b6f6",
    padding: "12px 0 20px",
  }}
>
  TRULEXITY GLOBAL AI
</div>
              <h2 style={{ textAlign: "center" }}>
                Choose Your Trulexity Plan
              </h2>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    "repeat(auto-fit, minmax(200px, 1fr))",
                  gap: "16px",
                  marginTop: "24px",
                }}
              >
                {[
                  { name: "Free", price: "₹0", limit: "20 requests/day" },
                  { name: "Plus", price: "₹299/month", limit: "250 requests/day" },
                  { name: "Premium", price: "₹1,299/month", limit: "Unlimited fair use" },
                  { name: "Pro", price: "₹4,999/month", limit: "Pro plan access" },
                ].map((plan) => (
                  <div
                    key={plan.name}
                    style={{
                      border: "1px solid #334155",
                      borderRadius: "12px",
                      padding: "20px",
                      textAlign: "center",
                      background: "#0f172a",
                    }}
                  >
                    <h3>{plan.name}</h3>
                    <h2>{plan.price}</h2>
                    <p>{plan.limit}</p>
                    {plan.name === "Free" ? (
                      <button
                        onClick={() => setShowPricing(false)}
                      >
                        Current Free Option
                      </button>
                    ) : (
 
<button
  onClick={async () => {
    const planConfig = {
      Plus: {
        createEndpoint: "create-plus-subscription",
        verifyEndpoint: "verify-plus-payment",
        description: "Plus Monthly Subscription - ₹299",
      },
      Premium: {
        createEndpoint: "create-premium-subscription",
        verifyEndpoint: "verify-premium-payment",
        description: "Premium Monthly Subscription - ₹1,299",
      },
      Pro: {
        createEndpoint: "create-pro-subscription",
        verifyEndpoint: "verify-pro-payment",
        description: "Pro Monthly Subscription - ₹4,999",
      },
    };

    const selectedPlan = planConfig[plan.name];

    if (!selectedPlan) {
      alert("This plan does not require payment.");
      return;
    }

    try {
      if (!auth.currentUser) {
        alert("Please sign in before subscribing.");
        return;
      }

      if (!window.Razorpay) {
        alert("Payment checkout could not load. Please refresh and try again.");
        return;
      }

      const idToken = await auth.currentUser.getIdToken(true);

      const response = await fetch(
        `https://trulexity-api.onrender.com/${selectedPlan.createEndpoint}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${idToken}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success || !data.subscriptionId) {
        throw new Error(data.error || "Could not create your subscription.");
      }

      const checkout = new window.Razorpay({
        key: process.env.REACT_APP_RAZORPAY_KEY_ID,
        subscription_id: data.subscriptionId,
        name: "Trulexity",
        description: selectedPlan.description,
        handler: async (payment) => {
          try {
            const verifyResponse = await fetch(
              `https://trulexity-api.onrender.com/${selectedPlan.verifyEndpoint}`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${idToken}`,
                },
                body: JSON.stringify(payment),
              }
            );

            const verification = await verifyResponse.json();

            if (
              !verifyResponse.ok ||
              !verification.success ||
              !verification.verified
            ) {
              alert(
                verification.error ||
                  "Payment verification is pending. Please contact support if money was deducted."
              );
              return;
            }

            alert(
              `${plan.name} subscription verified successfully. Please allow time for your plan access to update.`
            );
          } catch (error) {
            console.error("Payment verification error:", error);
            alert(
              "We couldn't confirm the subscription status. Please contact support before trying to pay again."
            );
          }
        },
        modal: {
          ondismiss: () => {
            console.log("Razorpay checkout closed.");
          },
        },
        theme: {
          color: "#1565C0",
        },
      });

      checkout.on("payment.failed", (event) => {
        console.error("Razorpay payment failed:", event.error);
        alert("Payment failed. Please check the details and try again.");
      });

      checkout.open();
    } catch (error) {
      console.error(`${plan.name} subscription error:`, error);
      alert(error.message || "Unable to start the subscription.");
    }
  }}
>
  
  Choose {plan.name}
</button>

                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* CAMERA */}

          

          {showCamera && (

            <div
              className="camera-box"
            >

              <video

                ref={
                  videoRef
                }

                autoPlay

                playsInline

                width="100%"

                style={{

                  borderRadius:
                    "15px",

                  maxHeight:
                    "400px",

                }}

              />


              <canvas

                ref={
                  canvasRef
                }

                style={{
                  display:
                    "none",
                }}

              />


              <button

                onClick={
                  capturePhoto
                }

                style={{

                  marginTop:
                    "15px",

                  padding:
                    "10px 20px",

                  borderRadius:
                    "10px",

                  cursor:
                    "pointer",

                }}

              >

                📸 Capture

              </button>
<button
  type="button"
  onClick={switchCamera}
  style={{
    marginTop: "10px",
    padding: "10px 18px",
    borderRadius: "10px",
    cursor: "pointer"
  }}
>
  🔄 Switch Camera
</button>
            </div>

          )}


          {/* ============================================
              TOP BAR
          ============================================= */}

          {!showPricing && (
  <div className="topbar">

            <div

              className="menu-btn"

              onClick={() =>
                setSidebarOpen(
                  !sidebarOpen
                )
              }

            >

              <FiMenu />

            </div>


            <div
              className="top-title"
            >
              TRULEXITY GLOBAL AI
            </div>
{deferredInstallPrompt && (
  <button
    type="button"
    className="install-app-btn"
    onClick={handleInstallApp}
  >
    📲 Install Trulexity
  </button>
)}

           <button
  type="button"
  className="logout"
  onClick={handleLogout}
>
  Logout
</button>

            </div>
)}


{/* ============================================
    MESSAGES
============================================= */}

          <div
  className="messages"
>

            {messages.map(
              (
                msg,
                index
              ) => (

                <div

                  key={
                    index
                  }

                  className={`message ${
                    msg.role ===
                    "user"
                      ? "user-message"
                      : ""
                  }`}

                >

                  <div
                    className="avatar"
                  >

                    {
                      msg.role ===
                      "user"

                        ? <FiUser />

                        : "T"
                    }

                  </div>


                  <div
                    className="bubble"
                  >

                    <ReactMarkdown
                      remarkPlugins={[
                        remarkGfm
                      ]}

                      components={{

                        a: ({
                          href,
                          children
                        }) => (

                          <a

                            href={
                              href
                            }

                            target="_blank"

                            rel="noopener noreferrer"

                            style={{
                              color:
                                "#4da6ff",

                              textDecoration:
                                "underline",
                            }}

                          >

                            {
                              children
                            }

                          </a>

                        ),

                      }}

                    >

                      {
                        msg.text ??
                        ""
                      }

                    </ReactMarkdown>
{msg.upgradeRequired && (
  <button
    onClick={() => setShowPricing(true)}
    style={{
      marginTop: "14px",
      padding: "10px 20px",
      background: "#1565C0",
      color: "#ffffff",
      border: "none",
      borderRadius: "8px",
      fontWeight: "bold",
      cursor: "pointer",
    }}
  >
    💎 Upgrade Plan
  </button>
)}

                    {/* IMAGE / GENERATED CONTENT */}

                    {(msg.image ||
                      msg.content) && (

                      <div
                        style={{
                          marginTop:
                            "15px",
                        }}
                      >

                        <img

                          src={

                            msg.content

                              ? (

                                msg.content.startsWith(
                                  "data:"
                                )

                                  ? msg.content

                                  : msg.content.startsWith(
                                      "http"
                                    )

                                    ? msg.content

                                    : `https://trulexity-api.onrender.com${msg.content}`

                              )

                              : (

                                msg.image.startsWith(
                                  "http"
                                )

                                  ? msg.image

                                  : `https://trulexity-api.onrender.com${msg.image}`

                              )

                          }

                          alt="Generated"

                          style={{

                            width:
                              "100%",

                            maxWidth:
                              "420px",

                            borderRadius:
                              "16px",

                            display:
                              "block",

                            marginTop:
                              "10px",

                            objectFit:
                              "cover",

                          }}

                        />


                        {msg.image && (

                          <div
                            style={{
                              marginTop:
                                "10px",

                              textAlign:
                                "center",
                            }}
                          >

                            <button

                              className="copy-btn"

                              onClick={
                                async () => {

                                  try {

                                    const imageUrl =
                                      msg.image.startsWith(
                                        "http"
                                      )

                                        ? msg.image

                                        : `https://trulexity-api.onrender.com${msg.image}`;


                                    const response =
                                      await fetch(
                                        imageUrl
                                      );


                                    const blob =
                                      await response.blob();


                                    const url =
                                      window.URL.createObjectURL(
                                        blob
                                      );


                                    const a =
                                      document.createElement(
                                        "a"
                                      );


                                    a.href =
                                      url;

                                    a.download =
                                      "trulexity-image.png"


                                    document.body.appendChild(
                                      a
                                    );


                                    a.click();


                                    a.remove();


                                    window.URL.revokeObjectURL(
                                      url
                                    );

                                  } catch (
                                    error
                                  ) {

                                    console.error(
                                      "Image download error:",
                                      error
                                    );

                                  }

                                }
                              }

                            >

                              Download Image

                            </button>

                          </div>

                        )}


                      </div>

                    )}


                    {/* ====================================
                        SOURCES / CITATIONS
                    ===================================== */}

                    {msg.sources &&
                      msg.sources.length >
                        0 && (

                      <div
                        style={{

                          marginTop:
                            "18px",

                          paddingTop:
                            "14px",

                          borderTop:
                            "1px solid rgba(148,163,184,0.10)",

                        }}
                      >

                        <div
                          style={{

                            display:
                              "flex",

                            alignItems:
                              "center",

                            justifyContent:
                              "space-between",

                            marginBottom:
                              "10px",

                          }}
                        >

                          <div
                            style={{

                              display:
                                "flex",

                              alignItems:
                                "center",

                              gap:
                                "8px",

                            }}
                          >

                            <div
                              style={{

                                width:
                                  "30px",

                                height:
                                  "30px",

                                borderRadius:
                                  "9px",

                                display:
                                  "flex",

                                alignItems:
                                  "center",

                                justifyContent:
                                  "center",

                                background:
                                  "linear-gradient(135deg,#0ea5e9,#2563eb)",

                                color:
                                  "#fff",

                                fontSize:
                                  "14px",

                                flexShrink:
                                  0,

                              }}
                            >
                              •
                            </div>


                            <span
                              style={{

                                color:
                                  "#e2e8f0",

                                fontSize:
                                  "14px",

                                fontWeight:
                                  "650",

                              }}
                            >
                              Sources
                            </span>


                            <span
                              style={{

                                color:
                                  "#64748b",

                                fontSize:
                                  "12px",

                              }}
                            >
                              {
                                msg.sources
                                  .length
                              }
                            </span>

                          </div>


                          <span
                            style={{

                              color:
                                "#64748b",

                              fontSize:
                                "11px",

                            }}
                          >
                            Click a source
                          </span>

                        </div>


                        <div

                          className="trulexity-source-feed"

                          style={{

                            display:
                              "flex",

                            flexDirection:
                              "column",

                            gap:
                              "7px",

                            maxHeight:
                              "330px",

                            overflowY:
                              "auto",

                            overflowX:
                              "hidden",

                            paddingRight:
                              "4px",

                            scrollBehavior:
                              "smooth",

                            WebkitOverflowScrolling:
                              "touch",

                            scrollbarWidth:
                              "thin",

                          }}

                        >

                          {msg.sources.map(
                            (
                              source,
                              sourceIndex
                            ) => {

                              const sourceUrl =
                                source.url ||
                                source.videoUrl ||
                                source.youtubeUrl;


                              if (
                                !sourceUrl
                              )
                                return null;


                              let domain =
                                source.source ||
                                "";


                              try {

                                if (
                                  !domain
                                ) {

                                  domain =
                                    new URL(
                                      sourceUrl
                                    )
                                      .hostname
                                      .replace(
                                        /^www\./,
                                        ""
                                      );

                                }

                              } catch {

                                domain =
                                  "web source";

                              }


                              const title =
                                source.title ||
                                source.name ||
                                domain ||
                                "Web Source";


                              return (

                                <a

                                  key={
                                    sourceIndex
                                  }

                                  href={
                                    sourceUrl
                                  }

                                  target="_blank"

                                  rel="noopener noreferrer"

                                  title={`Open ${title}`}

                                  style={{

                                    display:
                                      "flex",

                                    alignItems:
                                      "center",

                                    minHeight:
                                      "58px",

                                    width:
                                      "100%",

                                    boxSizing:
                                      "border-box",

                                    padding:
                                      "8px 10px",

                                    borderRadius:
                                      "12px",

                                    textDecoration:
                                      "none",

                                    background:
                                      "linear-gradient(90deg,rgba(15,23,42,0.94),rgba(18,35,58,0.76))",

                                    border:
                                      "1px solid rgba(56,189,248,0.16)",

                                    cursor:
                                      "pointer",

                                  }}

                                >

                                  <div

                                    style={{

                                      flex:
                                        "0 0 auto",

                                      width:
                                        "34px",

                                      height:
                                        "34px",

                                      borderRadius:
                                        "10px",

                                      display:
                                        "flex",

                                      alignItems:
                                        "center",

                                      justifyContent:
                                        "center",

                                      background:
                                        "linear-gradient(135deg,#0ea5e9,#2563eb)",

                                      color:
                                        "#fff",

                                      fontSize:
                                        "13px",

                                      fontWeight:
                                        "700",

                                    }}

                                  >

                                    {
                                      sourceIndex +
                                      1
                                    }

                                  </div>


                                  <div
                                    style={{

                                      flex:
                                        "1",

                                      minWidth:
                                        0,

                                      marginLeft:
                                        "11px",

                                      display:
                                        "flex",

                                      flexDirection:
                                        "column",

                                      justifyContent:
                                        "center",

                                      gap:
                                        "4px",

                                    }}
                                  >

                                    <div
                                      style={{

                                        color:
                                          "#e2e8f0",

                                        fontSize:
                                          "14px",

                                        fontWeight:
                                          "600",

                                        lineHeight:
                                          "1.3",

                                        overflow:
                                          "hidden",

                                        textOverflow:
                                          "ellipsis",

                                        whiteSpace:
                                          "nowrap",

                                      }}
                                    >

                                      {
                                        title
                                      }

                                    </div>


                                    <div
                                      style={{

                                        color:
                                          "#38bdf8",

                                        fontSize:
                                          "11px",

                                        overflow:
                                          "hidden",

                                        textOverflow:
                                          "ellipsis",

                                        whiteSpace:
                                          "nowrap",

                                      }}
                                    >

                                      {domain}

                                    </div>

                                  </div>


                                  <div
                                    style={{

                                      flex:
                                        "0 0 auto",

                                      width:
                                        "32px",

                                      height:
                                        "32px",

                                      borderRadius:
                                        "9px",

                                      display:
                                        "flex",

                                      alignItems:
                                        "center",

                                      justifyContent:
                                        "center",

                                      background:
                                        "rgba(14,165,233,0.08)",

                                      color:
                                        "#38bdf8",

                                      fontSize:
                                        "15px",

                                    }}
                                  >

                                    ↗

                                  </div>

                                </a>

                              );

                            }
                          )}

                        </div>


                        {msg.sources.length >
                          5 && (

                          <div
                            style={{

                              marginTop:
                                "8px",

                              textAlign:
                                "center",

                              color:
                                "#64748b",

                              fontSize:
                                "10px",

                            }}
                          >

                             Scroll for more sources

                          </div>

                        )}

                      </div>

                    )}

  {!msg.image && (<>
  <div className="file-actions-grid"></div>

                     {/* PDF */}
                    <button
                      className="copy-btn"

                      onClick={() =>
                        handleGenerateDocument(
                          "pdf",
                          msg.text ||
                          msg.content ||
                          ""
                        )
                      }
                    >
                      📄 PDF
                    </button>


                    {/* DOCX */}

                    <button
                      className="copy-btn"

                      onClick={() =>
                        handleGenerateDocument(
                          "docx",
                          msg.text ||
                          msg.content ||
                          ""
                        )
                      }
                    >
                      📘 DOCX
                    </button>


                    {/* XLSX */}

                    <button
                      className="copy-btn"

                      onClick={() =>
                        handleGenerateDocument(
                          "xlsx",
                          msg.text ||
                          msg.content ||
                          ""
                        )
                      }
                    >
                      📊 XLSX
                    </button>


                    {/* PPTX */}

                    <button
                      className="copy-btn"

                      onClick={() =>
                        handleGenerateDocument(
                          "pptx",
                          msg.text ||
                          msg.content ||
                          ""
                        )
                      }
                    >
                      📽️ PPTX
                    </button>


                    {/* HTML */}

                    <button
                      className="copy-btn"

                      onClick={() =>
                        handleGenerateDocument(
                          "html",
                          msg.text ||
                          msg.content ||
                          ""
                        )
                      }
                    >
                      🌐 HTML
                    </button>


                    {/* MARKDOWN */}

                    <button
                      className="copy-btn"

                      onClick={() =>
                        handleGenerateDocument(
                          "md",
                          msg.text ||
                          msg.content ||
                          ""
                        )
                      }
                    >
                      📝 MD
                    </button>


                    {/* TXT */}

                    <button
                      className="copy-btn"

                      onClick={() =>
                        handleGenerateDocument(
                          "txt",
                          msg.text ||
                          msg.content ||
                          ""
                        )
                      }
                    >
                      📄 TXT
                    </button>


                    {/* JSON */}

                    <button
                      className="copy-btn"

                      onClick={() =>
                        handleGenerateDocument(
                          "json",
                          msg.text ||
                          msg.content ||
                          ""
                        )
                      }
                    >
                      🧩 JSON
                    </button>


                    {/* XML */}

                    <button
                      className="copy-btn"

                      onClick={() =>
                        handleGenerateDocument(
                          "xml",
                          msg.text ||
                          msg.content ||
                          ""
                        )
                      }
                    >
                      🗂️ XML
                    </button>


                    {/* RTF */}

                    <button
                      className="copy-btn"

                      onClick={() =>
                        handleGenerateDocument(
                          "rtf",
                          msg.text ||
                          msg.content ||
                          ""
                        )
                      }
                    >
                      📄 RTF
                    </button>



                    </>)}
                    {/* READ ALOUD */}

                    <button
                      className="copy-btn"

                      onClick={() =>
                        speakText(
                          msg.text
                        )
                      }
                    >

                      <FiVolume2 />

                    </button>


                   {/* COPY */}

<button
  className="copy-btn"
  onClick={async () => {
    try {
      await navigator.clipboard.writeText(
        msg.text || ""
      );
    } catch (error) {
      console.error(
        "Copy error:",
        error
      );
    }
  }}
>
  📋 Copy
</button>

{/* SHARE */}

<button
  className="copy-btn"
  onClick={async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: "Trulexity AI",
          text: msg.text || "",
        });
      }
    } catch (error) {
      console.error(
        "Share error:",
        error
      );
    }
  }}
>
  📤 Share
</button>

                    {/* SAVE */}

                    <button

                      className="copy-btn"

                      onClick={() =>
                        saveChat(
                          messages
                        )
                      }

                    >
                      Save
                    </button>


                  </div>

                </div>

              )
            )}


            {/* TYPING */}

            {typingText && (

              <div
                className="message"
              >

                <div
                  className="avatar"
                >
                  T
                </div>


                <div
                  className="bubble"
                >
                  {typingText}
                </div>

              </div>

            )}


            <div
              ref={
                messagesEndRef
              }
            />

          </div>


          {/* ============================================
              INPUT AREA
          ============================================= */}

          {!showPricing && (
  <div className="input-area">

            <div
  className="input-box"
>

  <div
    className="composer-toolbar"
  >

    <div
      className="left-buttons"
    >

      {/* ANALYZE */}

                <div
                  {...getRootProps()}
                >

                  <input
                    {...getInputProps()}
                  />


                  <button

                    type="button"

                    className="icon-btn"

                    onClick={(e) => {

                      e.stopPropagation();

                      setShowAnalyzeMenu(
                        true
                      );

                    }}

                  >

                    🛠️ 

                  </button>

                </div>


                {/* MICROPHONE */}

                <button

                  className="icon-btn"

                  onClick={() => {

                    SpeechRecognition.startListening(
                      {
                        continuous:
                          false,

                        interimResults:
                          true,

                        language:
                          "en-IN",

                      }
                    );

                  }}

                >

                  <FiMic />

                </button>


                {/* VOICE ENABLE/DISABLE */}

                <button

                  className="icon-btn voice-toggle-btn"

                  onClick={() => {
  const nextVoiceState =
    !voiceEnabled;

  voiceEnabledRef.current =
    nextVoiceState;

  setVoiceEnabled(
    nextVoiceState
  );

  if (!nextVoiceState) {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }
}}

                >

                  {
                    voiceEnabled
                      ? "🎙️ Voice On"
                      : "🔇 Voice Off"
                  }

                </button>

              </div>


              {/* LANGUAGE */}

              <Select

                className="language-select"

                classNamePrefix="language"

                options={
                  languageOptions
                }

                value={

                  languageOptions
                    .flatMap(
                      (
                        group
                      ) =>
                        group.options
                    )
                    .find(
                      (
                        option
                      ) =>
                        option.label ===
                        selectedLanguage
                    ) ||
                    null

                }

                onChange={(
                  selectedOption
                ) => {

                  if (
                    selectedOption
                  ) {

                    setSelectedLanguage(
                      selectedOption.label
                    );

                  }

                }}

                placeholder="🌐 Select Language"

                isSearchable

                menuPlacement="auto"
menuPortalTarget={document.body}
styles={{
  menuPortal: (base) => ({
    ...base,
    zIndex: 999999,
  }),
}}
              />


              {/* VOICE */}

              <Select

                className="voice-select"

                classNamePrefix="voice"

                options={
                  voiceOptions
                }

                value={

                  voiceOptions.find(
                    (
                      option
                    ) =>
                      option.id ===
                      selectedVoice
                  ) ||
                  null

                }

                getOptionLabel={
                  (option) =>
                    option.name
                }

                getOptionValue={
                  (option) =>
                    option.id
                }

                onChange={(
                  selectedOption
                ) => {

                  if (
                    !selectedOption
                  )
                    return;


                  if (
                    selectedOption.id ===
                    "personal"
                  ) {

                    setShowPersonalVoice(
                      true
                    );

                    return;

                  }


                  setSelectedVoice(
                    selectedOption.id
                  );

                }}

                placeholder="🎙️ Select Voice"

                isSearchable={
                  false
                }

                menuPlacement="top"
menuPortalTarget={document.body}
styles={{
  menuPortal: (base) => ({
    ...base,
    zIndex: 999999,
  }),
}}
/>

</div>

{/* PERSONAL VOICE */}

              {showPersonalVoice && (

                <div
                  className="personal-voice-overlay"
                >

                  <div
                    className="personal-voice-modal"
                  >

                    <h2>
                      🎙️ Personal Voice
                    </h2>


                     <p>
  Create your personal voice for Trulexity.
</p>              


                    <input

                      type="text"

                      placeholder="Enter voice name"

                      className="personal-voice-name"

                    />


                    <div
                      className="personal-voice-buttons"
                    >

                      <button

                        type="button"

                        onClick={async () => {

                          try {

                            const stream =
                              await navigator.mediaDevices.getUserMedia({
                                audio:
                                  true,
                              });


                            const recorder =
                              new MediaRecorder(
                                stream
                              );


                            const audioChunks =
                              [];


                            recorder.ondataavailable =
                              (
                                event
                              ) => {

                                if (
                                  event
                                    .data
                                    .size >
                                  0
                                ) {

                                  audioChunks.push(
                                    event.data
                                  );

                                }

                              };


                            recorder.onstop =
                              async () => {

                                const audioBlob =
                                  new Blob(
                                    audioChunks,
                                    {
                                      type:
                                        "audio/webm",
                                    }
                                  );


                                const formData =
                                  new FormData();


                                formData.append(
                                  "voice",
                                  audioBlob,
                                  "personal-voice.webm"
                                );


                                const response =
                                  await fetch(
                                    "https://trulexity-api.onrender.com/upload-personal-voice",
                                    {
                                      method:
                                        "POST",

                                      body:
                                        formData,
                                    }
                                  );


                                const data =
                                  await response.json();


                                if (
                                  data.success
                                ) {

                                  setPersonalVoice(
                                    data.audioUrl
                                  );

                                  setSelectedVoice(
                                    "personal"
                                  );

                                  setShowPersonalVoice(
                                    false
                                  );

                                }

                              };


                            recorder.start();


                            setTimeout(
                              () => {

                                recorder.stop();

                                stream
                                  .getTracks()
                                  .forEach(
                                    (
                                      track
                                    ) =>
                                      track.stop()
                                  );

                              },

                              5000

                            );


                          } catch (
                            error
                          ) {

                            console.error(
                              "Microphone error:",
                              error
                            );

                            alert(
                              "Microphone permission is required."
                            );

                          }

                        }}

                      >

                        🔴 Record Voice

                      </button>


                      <button

                        type="button"

                        onClick={() =>
                          setShowPersonalVoice(
                            false
                          )
                        }

                      >
                        Cancel
                      </button>

                    </div>

                  </div>

                </div>

              )}


              {/* MAIN INPUT */}

              <input

                type="text"

                className="main-input"

                placeholder="Ask Trulexity anything..."

                value={
                  input
                }

                onChange={
                  (e) =>
                    setInput(
                      e.target.value
                    )
                }

                onKeyDown={
                  (e) => {

                    if (
                      e.key ===
                      "Enter"
                    ) {

                      e.preventDefault();

                      handleSend();

                    }

                  }
                }

              />


              {/* SEND */}

              <button

                className="send-btn"

                onClick={
                  handleSend
                }

              >

                <FiSend />

              </button>


            </div>

          </div>
)}

        </div>

      </div>


      {/* COMPACT PUBLIC WEBSITE FOOTER */}
      
      <footer
  style={{
    padding: "3px 8px",
    marginTop: "0px",
    textAlign: "center",
    borderTop: "1px solid #1e293b",
    fontSize: "12px",
    lineHeight: "16px",
    color: "#94a3b8",
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    gap: "3px 10px",
  }}
>
        <a
          href="/about"
          style={{ color: "#1685ff", textDecoration: "none" }}
        >
          About Us
        </a>
<a href="/guides" style={{ color: "#1685ff", textDecoration: "none" }}>
  AI Guides
</a>
        <a
          href="/contact"
          style={{ color: "#1685ff", textDecoration: "none" }}
        >
          Contact Us
        </a>

        <a
          href="/privacy"
          style={{ color: "#1685ff", textDecoration: "none" }}
        >
          Privacy Policy
        </a>

        <a
          href="/terms"
          style={{ color: "#1685ff", textDecoration: "none" }}
        >
          Terms of Service
        </a>

        <span>
          © {new Date().getFullYear()} Trulexity Global AI Technologies
        </span>
      </footer>

    </>

  );

}

export default App;