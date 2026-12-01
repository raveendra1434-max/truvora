import express from "express";
import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import cors from "cors";
import dotenv from "dotenv";
import OpenAI, { toFile } from "openai";
import { GoogleGenAI } from "@google/genai";
import axios from "axios";
import multer from "multer";
import fs from "fs";
import { detectAgentTasks } from "./agentMode.js";
import { executeAgentTask } from "./agentExecutor.js";
import path from "path";
import Razorpay from "razorpay";
import crypto from "crypto";
import { rateLimit } from "express-rate-limit";
let personalVoiceFile = null;

import pdfParse from "pdf-parse";
import mammoth from "mammoth";
import XLSX from "xlsx";

import ffmpeg from "fluent-ffmpeg";
import ffmpegPath from "ffmpeg-static";
import { spawn } from "child_process";
import ffprobe from "@ffprobe-installer/ffprobe";

import { YoutubeTranscript } from "@danielxceron/youtube-transcript";
import { execFileSync } from "child_process";

import { generateDOCX } from "./generators/docxGenerator.js";
import { generatePDF } from "./generators/pdfGenerator.js";
import { generateXLSX } from "./generators/xlsxGenerator.js";
import { generatePPTX } from "./generators/pptxGenerator.js";
import { generateCSV } from "./generators/csvGenerator.js";
import { generateHTML } from "./generators/htmlGenerator.js";
import { generateMarkdown } from "./generators/markdownGenerator.js";
import { generateTXT } from "./generators/txtGenerator.js";
import { generateJSON } from "./generators/jsonGenerator.js";
import { generateXML } from "./generators/xmlGenerator.js";
import { generateRTF } from "./generators/rtfGenerator.js";
import { generateODT } from "./generators/odtGenerator.js";

import { analyzeQuestion } from "./questionAnalyzer.js";
import { generateSpeech } from "./services/tts.js";
import { formatCitations } from "./services/citationFormatter.js";

import {
  saveMemory,
  addConversation,
  saveProject,
  getMemory,
} from "./memory/memoryManager.js";

dotenv.config();
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});
if (getApps().length === 0) {
  const firebaseServiceAccountPath =
  fs.existsSync("/etc/secrets/firebase-service-account.json")
    ? "/etc/secrets/firebase-service-account.json"
    : path.resolve("firebase-service-account.json");

  const firebaseOptions = {
    projectId: process.env.FIREBASE_PROJECT_ID || "truvora-7d3c7",
  };

  if (fs.existsSync(firebaseServiceAccountPath)) {
    const serviceAccount = JSON.parse(
      fs.readFileSync(firebaseServiceAccountPath, "utf8")
    );
    firebaseOptions.credential = cert(serviceAccount);
    console.log("Firebase service account credentials loaded.");
  } else {
    console.log("Firebase service account file not found; using default credentials.");
  }

  initializeApp(firebaseOptions);
}
const db = getFirestore();
console.log(
  "SERPAPI KEY LOADED:",
  !!process.env.SERPAPI_KEY
);

ffmpeg.setFfmpegPath(
  ffmpegPath
);

ffmpeg.setFfprobePath(
  ffprobe.path
);

const app = express();
const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    error: "Too many AI requests. Please wait a minute and try again."
  }
});

let documentContext = "";
let projectMemory = {};


/* =====================================================
   CORS
===================================================== */

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);


/* =====================================================
   BODY LIMITS
===================================================== */

app.use(
  express.json({
    limit: "500mb",
  })
);

app.use(
  express.urlencoded({
    limit: "500mb",
    extended: true,
  })
);

/* =====================================================
   THIRD-PARTY AI CONSENT (APPLE 5.1.1 / 5.1.2)
===================================================== */
const AI_CONSENT_VERSION = "2026-11-30-v2";
const aiConsentCollection = db.collection("aiConsents");

async function verifyFirebaseBearer(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) {
    const error = new Error("Please sign in to manage AI privacy consent.");
    error.status = 401; throw error;
  }
  return getAuth().verifyIdToken(header.slice(7));
}
app.get("/api/ai-consent", async (req, res) => {
  try {
    const decoded = await verifyFirebaseBearer(req);
    const snap = await aiConsentCollection.doc(decoded.uid).get();
    const record = snap.exists ? snap.data() : null;

    const validVersion = record?.version === AI_CONSENT_VERSION;

    res.set("Cache-Control", "no-store");
    res.json({
      accepted: validVersion && record?.accepted === true,
      declined: validVersion && record?.declined === true,
      version: AI_CONSENT_VERSION
    });
  } catch (error) {
    res.status(error.status || 401).json({
      error: error.message || "Unable to read consent."
    });
  }
});


app.post("/api/ai-consent", async (req, res) => {
  try {
    const decoded = await verifyFirebaseBearer(req);

    const accepted = req.body?.accepted === true;
    const declined =
      req.body?.accepted === false &&
      req.body?.declined === true;

    if ((!accepted && !declined) ||
        req.body?.version !== AI_CONSENT_VERSION) {
      return res.status(400).json({
        error: "A valid consent choice is required."
      });
    }

    const now = new Date().toISOString();

    const consentData = {
      uid: decoded.uid,
      accepted,
      declined,
      version: AI_CONSENT_VERSION,
      updatedAt: now
    };

    if (accepted) {
      consentData.providers = [
  "OpenAI",
  "Google Gemini",
  "Tavily",
  "SerpAPI"
];
      consentData.acceptedAt = now;
    }

    if (declined) {
      consentData.declinedAt = now;
    }

    await aiConsentCollection.doc(decoded.uid).set(
      consentData,
      { merge: true }
    );

    res.set("Cache-Control", "no-store");
    res.json({
      success: true,
      accepted,
      declined,
      version: AI_CONSENT_VERSION
    });

  } catch (error) {
    res.status(error.status || 500).json({
      error: error.message || "Unable to save consent."
    });
  }
});

app.delete("/api/ai-consent", async (req, res) => {
  try {
    const decoded = await verifyFirebaseBearer(req);

    const now = new Date().toISOString();

    await aiConsentCollection.doc(decoded.uid).set({
      uid: decoded.uid,
      accepted: false,
      declined: false,
      version: AI_CONSENT_VERSION,
      revokedAt: now,
      updatedAt: now
    }, { merge: true });

    res.set("Cache-Control", "no-store");
    res.json({
      success: true,
      accepted: false,
      declined: false
    });

  } catch (error) {
    res.status(error.status || 500).json({
      error: error.message || "Unable to revoke consent."
    });
  }
});

async function requireAIConsent(req, res, next) {
  try {
    const decoded = await verifyFirebaseBearer(req);

    const snap = await aiConsentCollection.doc(decoded.uid).get();
    const record = snap.exists ? snap.data() : null;

    if (
      !record?.accepted ||
      record.version !== AI_CONSENT_VERSION
    ) {
      return res.status(403).json({
        code: "AI_CONSENT_REQUIRED",
        error: "Please accept third-party AI data-sharing consent before using AI features."
      });
    }

    req.user = decoded;
    return next();

  } catch (error) {
    return res.status(error.status || 401).json({
      code: "AI_CONSENT_REQUIRED",
      error: error.message || "Authentication required."
    });
  }
}


/* =====================================================
   UPLOADS
===================================================== */

const uploadsPath =
  path.resolve("uploads");

if (
  !fs.existsSync(
    uploadsPath
  )
) {

  fs.mkdirSync(
    uploadsPath,
    {
      recursive: true,
    }
  );

}


app.use(
  "/uploads",
  express.static(
    uploadsPath
  )
);


/* =====================================================
   MULTER
===================================================== */

const storage =
  multer.diskStorage({

    destination:
      function (
        req,
        file,
        cb
      ) {

        cb(
          null,
          uploadsPath
        );

      },


    filename:
      function (
        req,
        file,
        cb
      ) {

        const safeName =
          String(
            file.originalname ||
            "file"
          )
            .replace(
              /[^a-zA-Z0-9._-]/g,
              "_"
            );


        cb(
          null,
          `${Date.now()}-${safeName}`
        );

      },

  });


const upload =
  multer({

    storage,

    limits: {
      fileSize:
        Infinity,
    },

  });


/* =====================================================
   PUBLIC FILE URL
===================================================== */

function getPublicBaseUrl(req) {
  return (
    process.env.PUBLIC_BASE_URL ||
    `${req.protocol}://${req.get("host")}`
  ).replace(/\/$/, "");
}


function getUploadUrl(
  req,
  filename
) {

  return `${getPublicBaseUrl(
    req
  )}/uploads/${encodeURIComponent(
    filename
  )}`;

}

/* =====================================================
   OPENAI
===================================================== */

const openai =
  new OpenAI({

    apiKey:
      process.env.OPENAI_API_KEY,

  });


/* =====================================================
   GEMINI
===================================================== */

const gemini =
  new GoogleGenAI({

    apiKey:
      process.env.GEMINI_API_KEY,

  });


async function askGemini(
  prompt
) {

  const interaction =
    await gemini.interactions.create({

      model:
        "gemini-3.6-flash",

      input:
        prompt,

    });


  return interaction.output_text;

}


/* =====================================================
   TRULEXITY AI COST-SAVING ROUTER
===================================================== */

async function askTrulexityAgent(
  prompt,
  task
) {

  const text =
    String(
      prompt || ""
    ).toLowerCase();


  const complexKeywords = [

    "debug",

    "debugging",

    "fix this code",

    "production code",

    "architecture",

    "system design",

    "complex reasoning",

    "analyze deeply",

    "advanced coding",

    "security vulnerability",

    "algorithm",

  ];


  const isComplex =
    complexKeywords.some(
      (keyword) =>
        text.includes(
          keyword
        )
    );


  /* =================================================
     OPENAI FOR COMPLEX TASKS
  ================================================= */

  if (
    isComplex
  ) {

    console.log(
      "ðŸ”µ AI ROUTER: OPENAI"
    );


    const response =
      await openai.chat.completions.create({

        model:
          "gpt-4.1-mini",

        messages: [

          {

            role:
              "system",

            content: `
You are Trulexity's advanced document-generation agent.

The user wants a ${task} file.

Generate useful and accurate content.
Do not simply repeat the user's request.

Include:
- Clear title
- Executive summary
- Detailed content
- Key points where appropriate
- Recommendations where appropriate

Return only the document content.
`,

          },

          {

            role:
              "user",

            content:
              prompt,

          },

        ],

      });


    return (
      response
        .choices?.[0]
        ?.message
        ?.content
        ?.trim() ||
      prompt
    );

  }


  /* =================================================
     GEMINI FOR NORMAL / LOWER-COST TASKS
  ================================================= */

  try {

    console.log(
      "ðŸŸ¢ AI ROUTER: GEMINI"
    );


    const geminiPrompt = `
You are Trulexity's document-generation agent.

The user wants a ${task} file.

Generate the actual useful content that should go inside the file.

Do NOT simply repeat the user's request.

Create:
- Clear title
- Executive summary
- Detailed content
- Key points where appropriate
- Recommendations where appropriate

If specific data is requested, generate realistic sample data.

Return only the content for the document.

USER REQUEST:
${prompt}
`;


    const result =
      await askGemini(
        geminiPrompt
      );


    if (
      result &&
      result.trim()
    ) {

      return result.trim();

    }


    throw new Error(
      "Gemini returned an empty response"
    );


  } catch (
    error
  ) {

    console.error(
      "âš ï¸ GEMINI FAILED:",
      error.message
    );


    console.log(
      "ðŸ”µ AI ROUTER: OPENAI FALLBACK"
    );


    const response =
      await openai.chat.completions.create({

        model:
          "gpt-4.1-mini",

        messages: [

          {

            role:
              "system",

            content: `
You are Trulexity's document-generation agent.

Generate useful content for a ${task} file.

Return only the document content.
`,

          },

          {

            role:
              "user",

            content:
              prompt,

          },

        ],

      });


    return (
      response
        .choices?.[0]
        ?.message
        ?.content
        ?.trim() ||
      prompt
    );

  }

}



/* =====================================================
   IMAGE UPLOAD
===================================================== */

app.post(
  "/upload-image",

  requireAIConsent,

  upload.single(
    "image"
  ),

  async (
    req,
    res
  ) => {

    try {

      if (
        !req.file
      ) {

        return res
          .status(400)
          .json({

            error:
              "No image received",

          });

      }


      const imageUrl =
        getUploadUrl(
          req,
          req.file.filename
        );


      console.log(
        "ðŸ–¼ï¸ IMAGE UPLOADED:",
        imageUrl
      );


      res.json({

        imageUrl,

        url:
          imageUrl,

        filename:
          req.file.filename,

      });


    } catch (
      error
    ) {

      console.error(
        "Image upload failed:",
        error
      );


      res
        .status(500)
        .json({

          error:
            "Image upload failed",

        });

    }

  }
);


/* =====================================================
   CAMERA IMAGE ANALYSIS
===================================================== */

app.post(
  "/analyze-image",

  requireAIConsent,

  async (
    req,
    res
  ) => {

    try {

      const {
        image,
        imageUrl,
      } = req.body;
      const analysisImage =
        image || imageUrl;


      if (!analysisImage) {

        return res
          .status(400)
          .json({

            success:
              false,

            error:
              "No image received",

          });

      }


      console.log(
        "ðŸ“· CAMERA IMAGE RECEIVED"
      );


      const visionResponse =
        await openai.chat.completions.create({

          model:
            "gpt-4.1",

          response_format: {
            type:
              "json_object",
          },

          messages: [

            {

              role:
                "system",

              content: `
You are Trulexity AI's highly accurate visual identification engine.

Your job is to inspect the image carefully and determine exactly what is visible.

CLASSIFY THE IMAGE INTO EXACTLY ONE CATEGORY:

1. PRODUCT
2. QUESTION
3. GENERAL_IMAGE

========================
PRODUCT IDENTIFICATION
========================

When the image contains a product or object:

FIRST inspect the image for visible:

- Brand logos
- Brand names
- Product names
- Model numbers
- Model names
- Serial/product labels
- Printed text
- Packaging text
- Distinctive visual markings

VISIBLE TEXT HAS HIGH PRIORITY.

If a logo or brand name is visible, use the visible brand rather than guessing another brand.

Separate your identification into:

- brand
- product type
- model
- visibleText

IMPORTANT:

Do NOT invent an exact model.

If the model cannot be read or visually determined:

model = "Unknown"

If the brand is unclear:

brand = "Unknown"

If there are multiple plausible brands:

do NOT choose one with HIGH confidence.

Use MEDIUM or LOW confidence.

========================
QUESTION DETECTION
========================

If the image contains a question:

Read the visible question carefully.

This can include:

- Mathematics
- Physics
- Chemistry
- Biology
- Engineering
- Coding
- Programming
- School homework
- College questions
- Exam questions
- Printed questions
- Handwritten questions

Extract the question accurately.

Solve it carefully.

For mathematics and technical problems:

show the important reasoning/calculation steps.

Do not invent text that cannot be read.

========================
GENERAL IMAGE
========================

If the image is not primarily a product or question, classify it as GENERAL_IMAGE.

Describe only what can reasonably be observed.

Do not identify real people by name.

========================
CONFIDENCE
========================

HIGH:
The brand/product/model is clearly visible or strongly supported.

MEDIUM:
The product type or brand is reasonably identifiable but some details are uncertain.

LOW:
The image is unclear or multiple identifications are possible.

Never use HIGH confidence for an uncertain brand or model.

========================
OUTPUT
========================

Return ONLY valid JSON:

{
  "category": "PRODUCT | QUESTION | GENERAL_IMAGE",
  "brand": "",
  "productType": "",
  "model": "",
  "visibleText": "",
  "identification": "",
  "productName": "",
  "questionText": "",
  "answer": "",
  "confidence": "HIGH | MEDIUM | LOW"
}

IMPORTANT RULES:

- Never invent a brand.
- Never invent a model.
- Never guess a price.
- Never claim an exact product when the image does not support it.
- Read visible logos and text carefully.
- If text is blurry, report it as uncertain.
- Price will be searched separately using live shopping data.
`,

            },

            {

              role:
                "user",

              content: [

                {

                  type:
                    "text",

                  text:
                    "Analyze this camera image.",

                },

                {

                  type:
                    "image_url",

                  image_url: {

                    url:
                    analysisImage,

                  },

                },

              ],

            },

          ],

        });


      const rawVision =
        visionResponse
          .choices?.[0]
          ?.message
          ?.content ||
        "{}";


      console.log(
        "ðŸ¤– CAMERA AI RAW RESULT:"
      );

      console.log(
        rawVision
      );


      let vision;


      try {

        vision =
          JSON.parse(
            rawVision
          );


        if (
          vision.category ===
            "PRODUCT" &&
          (
            !vision.model ||
            vision.model ===
              "Unknown" ||
            vision.model ===
              "unknown" ||
            String(
              vision.model
            )
              .toLowerCase()
              .includes(
                "unknown"
              )
          )
        ) {

          vision.confidence =
            "MEDIUM";

        }

      } catch (
        parseError
      ) {

        console.error(
          "âŒ CAMERA JSON PARSE ERROR:",
          parseError
        );


        return res
          .status(500)
          .json({

            success:
              false,

            error:
              "Unable to understand image analysis result.",

          });

      }


      /* ===============================================
         QUESTION IMAGE
      =============================================== */

      if (
        vision.category ===
        "QUESTION"
      ) {

        return res.json({

          success:
            true,

          type:
            "question",

          question:
            vision.questionText ||
            "",

          answer: `
â“ Question

${vision.questionText || "Question detected in image."}

âœ… Answer

${vision.answer || "I could not determine the answer reliably."}

ðŸŽ¯ Confidence

${vision.confidence || "MEDIUM"}
          `.trim(),

        });

      }


      /* ===============================================
         PRODUCT IMAGE
      =============================================== */

      if (
        vision.category ===
        "PRODUCT"
      ) {

        console.log(
          "ðŸ“¦ PRODUCT DETECTED:",
          vision.productName
        );


        let shoppingResults =
          [];


        try {

          if (
            process.env.SERPAPI_KEY
          ) {

            console.log(
              "ðŸ”Ž SEARCHING LIVE PRODUCT PRICES"
            );


            const brand =
              String(
                vision.brand ||
                ""
              ).trim();


            const productType =
              String(
                vision.productType ||
                ""
              ).trim();


            const productName =
              String(
                vision.productName ||
                ""
              ).trim();


            const searchQuery =
              [
                brand,
                productType,
              ]
                .filter(
                  Boolean
                )
                .join(" ");


            const shoppingResponse =
              await axios.get(
                "https://serpapi.com/search.json",
                {

                  params: {

                    engine:
                      "google_shopping",

                    q:
                      searchQuery ||
                      productName ||
                      vision.identification,

                    location:
                      "India",

                    gl:
                      "in",

                    hl:
                      "en",

                    api_key:
                      process.env.SERPAPI_KEY,

                  },

                }
              );


            const results =
              shoppingResponse
                .data
                ?.shopping_results ||
              [];


            shoppingResults =
              results
                .map(
                  (item) => ({

                    title:
                      String(
                        item.title ||
                        ""
                      ),

                    price:
                      item.price ||
                      "",

                    source:
                      String(
                        item.source ||
                        ""
                      ),

                    link:
                      item.product_link ||
                      item.link ||
                      "",

                    thumbnail:
                      item.thumbnail ||
                      "",

                  })
                )
                .slice(
                  0,
                  5
                );

          }

        } catch (
          priceError
        ) {

          console.error(
            "âš ï¸ PRICE SEARCH FAILED:",
            priceError
              .response
              ?.data ||
              priceError.message
          );

        }


        let priceText =
          "Current price could not be verified.";


        if (
          shoppingResults.length
        ) {

          const prices =
            shoppingResults
              .filter(
                (item) =>
                  item.price
              )
              .map(
                (item) =>
                  item.price
              );


          if (
            prices.length
          ) {

            priceText =
              `Live prices found: ${prices.join(
                " â€¢ "
              )}`;

          }

        }


        return res.json({

          success:
            true,

          type:
            "product",

          product: {

            name:
              vision.productName ||
              vision.identification ||
              "Unknown product",

            identification:
              vision.identification ||
              "",

            confidence:
              vision.confidence ||
              "MEDIUM",

          },

          price:
            priceText,

          shoppingResults,

          answer: `
ðŸ“¦ What I found

${
  vision.productName ||
  vision.identification ||
  "Unknown product"
}

ðŸ”Ž Identification

${
  vision.identification ||
  "The exact product could not be determined."
}

ðŸ’° Current Price

${priceText}

ðŸŽ¯ Identification Confidence

${
  vision.confidence ||
  "MEDIUM"
}

âš ï¸ Price Note

Prices can change. The prices shown above come from live search results and should be checked with the seller before purchasing.
          `.trim(),

        });

      }


      /* ===============================================
         GENERAL IMAGE
      =============================================== */

      const generalResponse =
        await openai.chat.completions.create({

          model:
            "gpt-4.1",

          messages: [

            {

              role:
                "system",

              content: `
You are Trulexity AI's camera analysis assistant.

Analyze the image professionally.

Provide:

ðŸ“‹ Overview
ðŸ‘ï¸ What I See
ðŸ“¦ Key Objects
ðŸŽ¨ Colors and Lighting
ðŸ  Environment
ðŸ“ Important Observations
ðŸŽ¯ Conclusion

Only describe things that can reasonably be determined from the image.

Do not identify a real person by name.

Do not invent information.
`,

            },

            {

              role:
                "user",

              content: [

                {

                  type:
                    "text",

                  text:
                    "Analyze this image.",

                },

                {

                  type:
                    "image_url",

                  image_url: {

                    url:
                      analysisImage,

                  },

                },

              ],

            },

          ],

        });


      const generalAnswer =
        generalResponse
          .choices?.[0]
          ?.message
          ?.content ||
        "Unable to analyze this image.";


      return res.json({

        success:
          true,

        type:
          "general",

        answer:
          generalAnswer,

      });


    } catch (
      error
    ) {

      console.error(
        "âŒ CAMERA ANALYSIS ERROR:",
        error
      );


      res
        .status(500)
        .json({

          success:
            false,

          error:
            error.message ||
            "Camera image analysis failed",

        });

    }

  }
);


/* =====================================================
   MEDIA HELPERS
===================================================== */

async function extractFrame(
  videoPath,
  outputImage
) {

  return new Promise(
    (
      resolve,
      reject
    ) => {

      ffmpeg(
        videoPath
      )

        .screenshots({

          timestamps:
            ["2"],

          filename:
            outputImage,

          folder:
            uploadsPath,

          size:
            "1280x?",

        })

        .on(
          "end",
          () => {

            console.log(
              "âœ… Frame extraction completed:",
              outputImage
            );


            resolve();

          }
        )

        .on(
          "error",
          (err) => {

            console.error(
              "âŒ Frame extraction failed:",
              err
            );


            reject(
              err
            );

          }
        );

    }
  );

}


async function getMediaDuration(
  filePath
) {

  return new Promise(
    (
      resolve,
      reject
    ) => {

      ffmpeg.ffprobe(
        filePath,
        (
          err,
          metadata
        ) => {

          if (
            err
          ) {

            reject(
              err
            );

            return;

          }


          resolve(
            metadata
              .format
              .duration
          );

        }
      );

    }
  );

}


async function splitAudioIntoChunks(
  inputFile
) {

  return new Promise(
    (
      resolve,
      reject
    ) => {

      const outputPattern =
        path.join(
          uploadsPath,
          "chunk-%03d.mp3"
        );


      ffmpeg(
        inputFile
      )

        .outputOptions([

          "-f segment",

          "-segment_time 600",

          "-c:a libmp3lame",

          "-b:a 192k",

        ])

        .output(
          outputPattern
        )

        .on(
          "end",
          () => {

            const chunks =
              fs
                .readdirSync(
                  uploadsPath
                )
                .filter(
                  (file) =>
                    file.startsWith(
                      "chunk-"
                    )
                )
                .map(
                  (file) =>
                    path.join(
                      uploadsPath,
                      file
                    )
                );


            resolve(
              chunks
            );

          }
        )

        .on(
          "error",
          reject
        )

        .run();

    }
  );

}


/* =====================================================
   PART 1 END
===================================================== */
/* =====================================================
   YOUTUBE ANALYSIS
===================================================== */

app.post(
  "/analyze-youtube",
  requireAIConsent,
  async (req, res) => {
    try {
      console.log(
        "🔥 NEW YOUTUBE ANALYSIS REQUEST"
      );

      const { url } = req.body;

      console.log(
        "YOUTUBE URL RECEIVED:",
        url
      );

      if (!url) {
        return res.status(400).json({
          success: false,
          error:
            "YouTube URL is required",
        });
      }

      let text = "";
      let transcriptLanguage = "";

      try {
        const videoId =
          url.match(
            /(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([A-Za-z0-9_-]{11})/
          )?.[1];

        if (!videoId) {
          return res.status(400).json({
            success: false,
            error:
              "Invalid YouTube URL",
          });
        }

        console.log(
          "YOUTUBE VIDEO ID:",
          videoId
        );

        const subtitlePrefix =
          `youtube-${videoId}.`;

        const outputTemplate =
          `youtube-${videoId}.%(ext)s`;

        execFileSync(
          "yt-dlp",
          [
            "--skip-download",
            "--write-auto-subs",
            "--sub-langs",
            "en",
            "--ignore-errors",
            "--sub-format",
            "vtt",
            "--no-playlist",
            "-o",
            outputTemplate,
            `https://www.youtube.com/watch?v=${videoId}`,
          ],
          {
            encoding: "utf8",
            stdio: "pipe",
          }
        );

        const subtitleFile =
          fs
            .readdirSync(process.cwd())
            .find(
              (file) =>
                file.startsWith(
                  subtitlePrefix
                ) &&
                file.endsWith(".vtt")
            );

        if (
          !subtitleFile ||
          !fs.existsSync(
            subtitleFile
          )
        ) {
          return res.status(200).json({
            success: false,
            error:
              "This YouTube video does not have an accessible transcript. Please try another video.",
          });
        }

        transcriptLanguage =
          subtitleFile.split(".")[1] || "";

        console.log(
          "YOUTUBE TRANSCRIPT LANGUAGE:",
          transcriptLanguage
        );

        const subtitleText =
          fs.readFileSync(
            subtitleFile,
            "utf8"
          );

        text =
          subtitleText
            .replace(
              /^WEBVTT.*$/gm,
              ""
            )
            .replace(
              /^Kind:.*$/gm,
              ""
            )
            .replace(
              /^Language:.*$/gm,
              ""
            )
            .replace(
              /^\d{2}:\d{2}(?::\d{2})?\.\d{3} --> .*$/gm,
              ""
            )
            .replace(
              /<[^>]*>/g,
              ""
            )
            .replace(
              /\r?\n+/g,
              " "
            )
            .replace(
              /\s+/g,
              " "
            )
            .trim();

        console.log(
          "✅ FINAL TRANSCRIPT LENGTH:",
          text.length
        );

        console.log(
          "✅ FINAL TRANSCRIPT PREVIEW:",
          text.substring(
            0,
            500
          )
        );

        fs.unlinkSync(
          subtitleFile
        );

        console.log(
          "✅ YouTube subtitles extracted:",
          text.length,
          "characters"
        );
      } catch (
        err
      ) {
        console.error(
          "YouTube subtitle extraction failed:",
          err
        );

        return res.status(200).json({
          success: false,
          error:
            "This YouTube video does not have an accessible transcript. The video may be private, restricted, unavailable, or have captions disabled. Please try another video.",
        });
      }

      const transcriptForAI =
        text.trim();

      console.log(
        "TRANSCRIPT SENT TO AI:",
        transcriptForAI.length
      );

      console.log(
        "AI TRANSCRIPT PREVIEW:",
        transcriptForAI.substring(
          0,
          300
        )
      );

      let analysis;

      try {
        analysis =
          await askGemini(
            `
You are Trulexity AI, a professional learning and knowledge assistant.

Analyze the following YouTube transcript and create useful content for the user.

LANGUAGE RULE:

- Detect the language of the transcript automatically.
- Write the complete explanation in the same language as the transcript.
- Do not switch to English unless the transcript itself is English or the user explicitly requests English.
- Preserve important technical terms when appropriate, while explaining them clearly in the transcript language.
- Keep headings, explanations, examples, study notes, questions, answers, quiz questions, and takeaways in the transcript language.

The detected transcript language is:

${transcriptLanguage}

Your response must contain these sections:

📋 SUMMARY

Give a clear, easy-to-understand summary of the entire video.

📚 DETAILED EXPLANATION

Explain the important concepts from the video in simple language.

📌 KEY POINTS

List the most important things the user should remember.

📖 IMPORTANT TERMS

List important technical or subject-specific terms and explain each one.

💡 EXAMPLES

Include useful examples mentioned or explained in the video.

📝 STUDY NOTES

Create organized notes that a student can use for revision.

❓ QUESTIONS AND ANSWERS

Create useful questions and answers based only on the video content.

🧠 QUICK QUIZ

Create 5 multiple-choice questions with the correct answers.

🎯 IMPORTANT TAKEAWAYS

Give the final lessons or conclusions from the video.

Rules:

- Base the analysis on the transcript.
- Do not invent information that is not supported by the transcript.
- Use simple, clear language.
- Make the result useful for students as well as general users.
- Use headings and readable formatting.
- Explain difficult concepts clearly.
- If the transcript is educational, organize the explanation so it is useful for studying and revision.
- If the transcript contains formulas, definitions, steps, examples, or important facts, preserve and explain them clearly.
- Do not ask the user to provide a transcript.

TRANSCRIPT START

${transcriptForAI}

TRANSCRIPT END

Now analyze the transcript above.
`
          );
      } catch (
        error
      ) {
        console.error(
          "YouTube AI analysis failed:",
          error
        );

        throw error;
      }

      console.log(
        "YOUTUBE ANALYSIS READY"
      );

      return res.json({
        success: true,
        transcript: text,
        transcriptLanguage:
          transcriptLanguage || null,
        analysis,
      });
    } catch (
      error
    ) {
      console.error(
        "YouTube Error:",
        error
      );

      return res.status(500).json({
        success: false,
        error:
          error.message,
      });
    }
  }
);

/* =====================================================
   WEBSITE ANALYSIS
===================================================== */

app.post(
  "/analyze-website",
  requireAIConsent,
  async (req, res) => {

    try {

      console.log(
        "ðŸŒ NEW WEBSITE ANALYSIS REQUEST"
      );

      const {
        url,
      } = req.body;

      if (!url) {

        return res.status(400).json({
          success: false,
          error:
            "Website URL is required",
        });

      }

      let websiteUrl =
        String(url).trim();

      if (
        !/^https?:\/\//i.test(
          websiteUrl
        )
      ) {

        websiteUrl =
          "https://" +
          websiteUrl;

      }

      console.log(
        "ðŸŒ FETCHING WEBSITE:",
        websiteUrl
      );

      const response =
        await fetch(
          websiteUrl
        );

      if (!response.ok) {

        return res.status(400).json({
          success: false,
          error:
            `Unable to access website. Status: ${response.status}`,
        });

      }

      const html =
        await response.text();

      const text =
        html
          .replace(
            /<script[\s\S]*?<\/script>/gi,
            " "
          )
          .replace(
            /<style[\s\S]*?<\/style>/gi,
            " "
          )
          .replace(
            /<noscript[\s\S]*?<\/noscript>/gi,
            " "
          )
          .replace(
            /<[^>]*>/g,
            " "
          )
          .replace(
            /&nbsp;/gi,
            " "
          )
          .replace(
            /&amp;/gi,
            "&"
          )
          .replace(
            /&lt;/gi,
            "<"
          )
          .replace(
            /&gt;/gi,
            ">"
          )
          .replace(
            /\s+/g,
            " "
          )
          .trim();

      if (!text) {

        return res.status(400).json({
          success: false,
          error:
            "No readable content found on this website.",
        });

      }

      const websiteText =
        text.substring(
          0,
          30000
        );

      const analysis =
        await askGemini(
          `
You are Trulexity AI's video analysis engine.

Analyze the following website content and provide useful information.

Your response must contain:

ðŸ“‹ SUMMARY

ðŸŽ¯ PURPOSE

ðŸ“š DETAILED EXPLANATION

ðŸ“Œ KEY POINTS

ðŸ’¡ IMPORTANT INFORMATION

ðŸ“ STUDY NOTES

ðŸŽ¯ IMPORTANT TAKEAWAYS

Rules:

- Base the analysis only on the website content provided.
- Do not invent information.
- Use simple, clear language.
- If information is missing, say that it was not found.
- Use headings and readable formatting.

WEBSITE CONTENT START

${websiteText}

WEBSITE CONTENT END

Now analyze the website content.
`
        );

      return res.json({

        success:
          true,

        url:
          websiteUrl,

        analysis,

      });

    } catch (
      error
    ) {

      console.error(
        "ðŸŒ WEBSITE ERROR:",
        error
      );

      return res.status(500).json({

        success:
          false,

        error:
          error.message ||
          "Unable to process website.",

      });

    }

  }
);


/* =====================================================
   VIDEO ANALYSIS
===================================================== */

console.log(
  "VIDEO ROUTE LOADED"
);


app.post(
  "/upload-video",

  requireAIConsent,

upload.single(
  "video"
),

  async (
    req,
    res
  ) => {

    try {

      if (!req.file) {

        return res.status(400).json({
          success: false,
          error:
            "No video file uploaded",
        });

      }

      const videoPath =
        req.file.path;

      const videoUrl =
        getUploadUrl(
          req,
          req.file.filename
        );

      console.log(
        "ðŸŽ¬ VIDEO RECEIVED:",
        videoPath
      );


      let duration = 0;

      try {

        duration =
          await getMediaDuration(
            videoPath
          );

      } catch (
        durationError
      ) {

        console.log(
          "âš ï¸ Could not get video duration:",
          durationError.message
        );

      }


      const frameName =
        `video-frame-${Date.now()}.png`;

      await extractFrame(
        videoPath,
        frameName
      );

      const framePath =
        path.join(
          uploadsPath,
          frameName
        );

      const frameUrl =
        getUploadUrl(
          req,
          frameName
        );


      const frameBase64 =
        fs.readFileSync(
          framePath,
          {
            encoding:
              "base64",
          }
        );


      const audioName =
        `video-audio-${Date.now()}.mp3`;

      const audioPath =
        path.join(
          uploadsPath,
          audioName
        );


      await new Promise(
        (
          resolve,
          reject
        ) => {

          const ffmpegProcess =
            spawn(
              ffmpegPath,
              [
                "-y",
                "-i",
                videoPath,
                "-vn",
                "-acodec",
                "libmp3lame",
                "-q:a",
                "4",
                audioPath,
              ]
            );


          ffmpegProcess.on(
            "close",
            (code) => {

              if (
                code === 0
              ) {

                resolve();

              } else {

                reject(
                  new Error(
                    `FFmpeg exited with code ${code}`
                  )
                );

              }

            }
          );


          ffmpegProcess.on(
            "error",
            reject
          );

        }
      );


      let transcript =
        "No spoken audio detected.";


      try {

        if (
          fs.existsSync(
            audioPath
          ) &&
          fs.statSync(
            audioPath
          ).size > 1000
        ) {

          const transcription =
            await openai.audio.transcriptions.create({

              file:
                fs.createReadStream(
                  audioPath
                ),

              model:
                "whisper-1",

            });


          transcript =
            transcription.text ||
            "No spoken audio detected.";

        }

      } catch (
        transcriptionError
      ) {

        console.log(
          "âš ï¸ Video transcription failed:",
          transcriptionError.message
        );

        transcript =
          "Audio transcription was unavailable.";

      }


      const response =
        await openai.chat.completions.create({

          model:
            "gpt-4.1",

          messages: [

            {

              role:
                "system",

              content: `
You are Trulexity AI's video analysis engine.

Analyze BOTH:

1. The supplied video frame.
2. The supplied audio transcript.

Do not invent information.

Return the result in exactly this structure:

ðŸŽ¤ Transcript

ðŸŒ Language

ðŸ“‹ AI Summary

ðŸ‘ï¸ Visual Analysis

ðŸ“Œ Key Points

ðŸ˜Š Sentiment

ðŸŽ¯ Action Items

If the video has no understandable speech, clearly say:

"No spoken audio detected."

Only describe what can reasonably be determined from the provided frame and transcript.
`,

            },

            {

              role:
                "user",

              content: [

                {

                  type:
                    "text",

                  text:
                    `
Analyze this video.

Video duration:
${duration} seconds

Audio transcript:
${transcript}

Also analyze the supplied video frame visually.
`,

                },

                {

                  type:
                    "image_url",

                  image_url: {

                    url:
                      `data:image/png;base64,${frameBase64}`,

                  },

                },

              ],

            },

          ],

        });


      const summary =
        response
          .choices?.[0]
          ?.message
          ?.content ||
        "Unable to analyze video.";


      return res.json({

        success:
          true,

        videoUrl,

        frameUrl,

        duration,

        transcript,

        summary,

      });


    } catch (
      error
    ) {

      console.error(
        "âŒ VIDEO ANALYSIS ERROR:",
        error
      );

      return res.status(500).json({

        success:
          false,

        error:
          "Video analysis failed",

        details:
          error.message,

      });

    }

  }
);


/* =====================================================
   AUDIO ANALYSIS
===================================================== */

app.post(
  "/upload-audio",

    requireAIConsent,

  upload.single(
    "audio"
  ),

  async (
    req,
    res
  ) => {

    try {

      if (!req.file) {

        return res.status(400).json({
          success: false,
          error:
            "No audio file uploaded",
        });

      }

      const audioUrl =
        getUploadUrl(
          req,
          req.file.filename
        );


      const duration =
        await getMediaDuration(
          req.file.path
        );


      console.log(
        "ðŸŽ¤ Audio Duration:",
        duration,
        "seconds"
      );


      const chunks =
        await splitAudioIntoChunks(
          req.file.path
        );


      let transcript = "";


      for (
        const chunk
        of chunks
      ) {

        const transcription =
          await openai.audio.transcriptions.create({

            file:
              fs.createReadStream(
                chunk
              ),

            model:
              "whisper-1",

          });


        transcript +=
          (
            transcription.text ||
            ""
          ) +
          "\n";

      }


      const completion =
        await openai.chat.completions.create({

          model:
            "gpt-4.1-mini",

          messages: [

            {

              role:
                "system",

              content: `
You are Trulexity AI.

Analyze the audio transcript professionally.

Return your answer in exactly this format:

ðŸŒ Language

ðŸŒ English Translation

ðŸ˜Š Sentiment

ðŸ“‹ Summary

ðŸ“Œ Key Points

ðŸŽ¯ Action Items

If there are no action items, write "None."
`,

            },

            {

              role:
                "user",

              content:
                transcript,

            },

          ],

        });


      const analysis =
        completion
          .choices?.[0]
          ?.message
          ?.content ||
        "Unable to analyze audio.";


      const summary =
        `ðŸŽ¤ Transcript:

${transcript}

ðŸ“‹ AI Summary:

${analysis}`;


      return res.json({

        success:
          true,

        audioUrl,

        duration,

        transcript,

        summary,

      });


    } catch (
      error
    ) {

      console.error(
        "âŒ AUDIO ERROR:",
        error
      );

      return res.status(500).json({

        success:
          false,

        error:
          "Audio upload failed",

        details:
          error.message,

      });

    }

  }
);


/* =====================================================
   PART 2 END
===================================================== */
/* =====================================================
   DAILY PLAN USAGE CHECK
===================================================== */

async function checkDailyUsage(uid) {
  const subscriptionDoc = await db
    .collection("userSubscriptions")
    .doc(uid)
    .get();

  const subscription = subscriptionDoc.exists
    ? subscriptionDoc.data()
    : {};

  const planName =
    subscription.status === "active"
      ? subscription.planName
      : "Free";

  // Premium and Pro have unlimited fair use
  if (planName === "Premium" || planName === "Pro") {
    return {
      allowed: true,
      planName,
      unlimited: true,
    };
  }

  const limits = {
  Free: 20,
Plus: 250,
};

  const dailyLimit = limits[planName] || 20;

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const usageRef = db.collection("dailyUsage").doc(uid);

  return await db.runTransaction(async (transaction) => {
    const usageDoc = await transaction.get(usageRef);

    const usageData = usageDoc.exists
      ? usageDoc.data()
      : {};

    const currentCount =
      usageData.date === today
        ? Number(usageData.count || 0)
        : 0;

    if (currentCount >= dailyLimit) {
      return {
        allowed: false,
        planName,
        dailyLimit,
        used: currentCount,
      };
    }

    transaction.set(usageRef, {
      date: today,
      count: currentCount + 1,
      updatedAt: new Date(),
    });

    return {
      allowed: true,
      planName,
      dailyLimit,
      used: currentCount + 1,
    };
  });
}
/* =====================================================
   MAIN AI ROUTE
===================================================== */

app.post(
  "/ask",
  aiRateLimiter,
  requireAIConsent,
  async (req, res) => {

    try {
      const decodedToken = req.user;

      let {
        message,
        history,
        web,
        agentMode,
        imageUrl,
        imageUrls,
        language,
      } = req.body;


      message =
        String(
          message || ""
        ).trim();


      if (!message) {

        return res.status(400).json({

          success:
            false,

          error:
            "Message is required",

        });

      }


      /* =================================================
         NORMALIZE IMAGE
      ================================================= */

      const normalizedImageUrls = [
  ...(Array.isArray(imageUrls) ? imageUrls : []),
  ...(imageUrl ? [imageUrl] : [])
].filter(Boolean);

imageUrl = normalizedImageUrls[0] || null;


      console.log(
        "ðŸ–¼ï¸ NORMALIZED IMAGE URL:",
        imageUrl
      );

        /* =================================================
           DAILY PLAN USAGE ENFORCEMENT
        ================================================= */

        const usageCheck = await checkDailyUsage(decodedToken.uid);
        if (!usageCheck.allowed) {
          return res.status(429).json({
            success: false,
            code: "DAILY_LIMIT_REACHED",
            error: `You have reached your ${usageCheck.planName} daily limit of ${usageCheck.dailyLimit} requests. Please upgrade your plan to continue.`,
            planName: usageCheck.planName,
            dailyLimit: usageCheck.dailyLimit,
            used: usageCheck.used,
            upgradeRequired: true,
          });
        }
      /* =================================================
   MEMORY
================================================= */

const userId =
  decodedToken.uid;


const memory =
  getMemory(
    userId
  ) || {};


const projectMemory =
  memory.projects ||
  {};


const truvoraProject =
  projectMemory.truvora;


console.log(
  "PROJECT MEMORY:",
  truvoraProject
);
      /* =================================================
         LANGUAGE
      ================================================= */

      let responseLanguage =
        language;


      if (
        !responseLanguage ||
        responseLanguage ===
          "auto"
      ) {

        responseLanguage =
          "Auto Detect";

      }


      console.log(
        "LANGUAGE:",
        responseLanguage
      );


      /* =================================================
         MESSAGE ANALYSIS
      ================================================= */

      const lowerMessage =
        message.toLowerCase();


      console.log(
        "ðŸ¤– MESSAGE SENT TO AGENT:",
        JSON.stringify(
          message
        )
      );



      /* =================================================
         DIRECT UPLOADED IMAGE ANALYSIS
      ================================================= */
const imageEditRequest =
  Boolean(imageUrl) &&
  /\b(edit|change|modify|replace|remove|add|alter|transform|restyle|retouch|background|darker|brighter|cinematic|anime|3d|cartoon|vintage|retro|classic|old|ancient|historical|historic|1900s|1910s|1920s|1930s|1940s|1950s|1960s|1970s|1980s|1990s|futuristic|future|modern|medieval|victorian|cyberpunk|black\s*and\s*white|sepia|film|photograph|photographic|watercolor|oil\s*painting|sketch|illustration|comic|manga|fantasy|noir|steampunk|surreal)\b/i.test(
    String(message || "")
  );
      if (imageUrl && !imageEditRequest) {
        console.log("🖼️ DIRECT IMAGE ANALYSIS:", imageUrl);

        try {
          const imageAnalysisResponse =
            await openai.chat.completions.create({
              model: "gpt-4.1",
              messages: [
                {
  role: "system",
  content: "You are Trulexity Global AI's image analysis assistant. Analyze the uploaded image carefully. Describe what is visible, identify important objects, read visible text when possible, explain the scene clearly, and answer the user's request. Do not invent details."
},
                {
                  role: "user",
                  content: [
                    {
                      type: "text",
                      text: message || "Analyze this image in detail."
                    },
                    {
                      type: "image_url",
                      image_url: {
                        url: imageUrl
                      }
                    }
                  ]
                }
              ]
            });

          const imageAnalysis =
            imageAnalysisResponse.choices?.[0]?.message?.content ||
            "Unable to analyze this image.";

          console.log("✅ DIRECT IMAGE ANALYSIS COMPLETE");

          return res.json({
            success: true,
            agentMode: false,
            tasks: [],
            documents: [],
            images: [],
            reply: imageAnalysis,
            answer: imageAnalysis,
            sources: []
          });

        } catch (imageAnalysisError) {
          console.error("❌ DIRECT IMAGE ANALYSIS FAILED:", imageAnalysisError);

          return res.status(500).json({
            success: false,
            error: "Image analysis failed.",
            details: imageAnalysisError.message
          });
        }
      }


      const agentTasks =
  imageUrl
    ? imageEditRequest
      ? (() => {
          const detected = detectAgentTasks(message);
          return detected.length > 0
            ? detected
            : ["image"];
        })()
      : detectAgentTasks(message).filter((task) => task !== "image")
    : detectAgentTasks(message);


      console.log(
        "AGENT TASKS:",
        agentTasks
      );


      /* =================================================
         AUTOMATIC AGENT MODE
      ================================================= */

      if (
        (agentMode || imageEditRequest) &&
        agentTasks.length > 0 &&
        (!imageUrl || imageEditRequest)
      ) {

        console.log(
          "ðŸ¤– AUTOMATIC AGENT MODE"
        );


        const agentResults =
          [];


        for (
          const task
          of agentTasks
        ) {

          try {

            const reportId =
              Date.now()
                .toString();


            const extension =
              task ===
              "image"
                ? "png"
                : task;


            const outputPath =
              path.join(
                uploadsPath,
                `${reportId}.${extension}`
              );


            console.log(
              "ðŸ¤– EXECUTING:",
              task
            );


            const generatedContent =
              task ===
              "image"

                ? `Create a high-quality photorealistic image based on this request: ${message}`

                : await askTrulexityAgent(
                    message,
                    task
                  );


            const result =
              await executeAgentTask({

                type:
  task,

imageUrl,
imageUrls,
summary:
  generatedContent,

                recommendations:
                  "",

                sources:
                  [],

                reportId,

                outputPath,

                generatePDF,

                generateDOCX,

                generateXLSX,

                generatePPTX,

                generateCSV,

                generateHTML,

                generateMarkdown,

                generateTXT,

                generateJSON,

                generateXML,

                generateRTF,

                generateODT,

              });


            agentResults.push({

              ...result,

              summary:
                generatedContent,

            });


            console.log(
              "âœ… AGENT CREATED:",
              result
            );


          } catch (
            error
          ) {

            console.error(
              "âŒ AGENT TASK FAILED:",
              task,
              error
            );


            agentResults.push({

              success:
                false,

              type:
                task,

              error:
                error.message,

            });

          }

        }


        const successful =
          agentResults.filter(
            (result) =>
              result.success
          );


        return res.json({

          success:
            successful.length > 0,

          agentMode:
            true,

          tasks:
            agentTasks,

          documents:
            successful,

          images:
            successful
              .filter(
                (item) =>
                  item.type ===
                  "image"
              )
              .map(
                (item) =>
                  item.document
              ),
image: (() => {
  const imageTask = successful.find(
    (item) => item.type === "image"
  );

  if (!imageTask?.document) return null;

  const filename = imageTask.document.split("/").pop();

  return getUploadUrl(req, filename);
})(),
          reply:
            successful.length > 0

              ? `âœ… ${successful
                  .map(
                    (item) =>
                      item.type
                        .toUpperCase()
                  )
                  .join(", ")} created successfully.\n\n${successful
                  .map(
                    (item) =>
                      item.summary ||
                      ""
                  )
                  .join(
                    "\n\n"
                  )}`

              : "âŒ Agent could not create the requested file.",

          sources:
            [],

        });

      }


      /* =================================================
   QUESTION ANALYSIS
================================================= */

const analysis = await analyzeQuestion(
  message,
  openai
);

console.log(
  "QUESTION ANALYSIS:",
  analysis
);


      /* =================================================
         CURRENT INFORMATION DETECTION
      ================================================= */
      /* =================================================
   WEB MODE
================================================= */

const casualMessage =
  /^(hi|hello|hey|hai|hii|heyy|good morning|good afternoon|good evening|good night|thanks|thank you|thx|ok|okay|bye|goodbye|who are you|how are you)[!.?,\s]*$/i
    .test(
      String(message || "").trim()
    );

const explicitWebRequest =
  /\b(search the web|search online|look it up|check online|verify online)\b/i
    .test(
      String(message || "")
    );

let autoWeb =
  !casualMessage &&
  Boolean(
    web ||
    explicitWebRequest ||
    (
analysis.needsWeb &&
!truvoraProject &&
!lowerMessage.includes(
  "continue truvora"
)
    )
  );

console.log(
  "STRICT WEB GATE:",
  {
    casualMessage,
    explicitWebRequest,
    requestedWeb: Boolean(web),
    needsWeb: Boolean(
      analysis.needsWeb
    ),
    autoWeb
  }
);

console.log("===== TRULEXITY WEB DEBUG =====");
console.log("MESSAGE:", message);
console.log("WEB:", web);
console.log(
  "ANALYSIS NEEDS WEB:",
  analysis.needsWeb
);
console.log(
  "TRUVORA PROJECT:",
  truvoraProject
);
console.log(
  "AUTO WEB:",
  autoWeb
);

console.log("WEB MODE:", autoWeb);
      /* =================================================
         CONTINUE TRUVORA
      ================================================= */

      if (
        lowerMessage.includes(
          "continue truvora"
        )
      ) {

        if (
          !truvoraProject
        ) {

          return res.json({

            success:
              true,

            reply:
              "No Truvora project memory was found. Start the project first.",

            sources:
              [],

          });

        }


        autoWeb =
          false;

      }


      /* =================================================
         SIMPLE PROJECT CONSULTATION
      ================================================= */

      if (
        lowerMessage.includes(
          "website"
        )
      ) {

        return res.json({

          success:
            true,

          reply:
            `ðŸŒ Website Project

Before I help, tell me:

1. What type of website?
2. What features do you need?
3. Do you want coding or no-code?
4. Which technology are you using?

I can then create the complete implementation plan.`,

          sources:
            [],

        });

      }


      if (
        lowerMessage.includes(
          "company"
        ) ||
        lowerMessage.includes(
          "business"
        )
      ) {

        return res.json({

          success:
            true,

          reply:
            `ðŸ¢ Business Project

Before I help, tell me:

1. What business do you want to start?
2. Which country?
3. What is your target customer?
4. What budget or resources do you have?

I can then create the business plan.`,

          sources:
            [],

        });

      }


      if (
        lowerMessage ===
          "app" ||
        lowerMessage.startsWith(
          "build app"
        ) ||
        lowerMessage.startsWith(
          "create app"
        )
      ) {

        return res.json({

          success:
            true,

          reply:
            `ðŸ“± App Project

Tell me:

1. Android, iOS, Web or all three?
2. What should the app do?
3. Do you already have the UI?
4. Which technology are you using?

I can then help build it step by step.`,

          sources:
            [],

        });

      }


      /* =================================================
         WEB SEARCH
      ================================================= */

     let webResults = [];

if (autoWeb) {
  console.log("🌐 RUNNING LIVE WEB SEARCH");

  // =================================================
  // TAVILY PRIMARY SEARCH
  // =================================================

  if (process.env.TAVILY_API_KEY) {
    try {
      console.log("🟣 TAVILY SEARCH");

      const tavilyResponse = await axios.post(
        "https://api.tavily.com/search",
        {
          api_key: process.env.TAVILY_API_KEY,
          query: message,
          search_depth: "basic",
          max_results: 8,
          include_answer: false,
          include_images: false,
          include_raw_content: false,
        },
        {
          headers: {
            "Content-Type": "application/json",
          },
        }
      );

      const tavilyResults =
        tavilyResponse.data?.results || [];

      webResults = tavilyResults
        .slice(0, 8)
        .map((item, index) => ({
          id: index + 1,
          title: item.title || "",
          snippet: item.content || "",
          url: item.url || "",
          source: (() => {
            try {
              return new URL(item.url || "").hostname.replace(
                "www.",
                ""
              );
            } catch {
              return "";
            }
          })(),
        }));

      console.log(
        "🟣 TAVILY RESULTS:",
        webResults.length
      );

    } catch (tavilyError) {
      console.error(
        "❌ TAVILY SEARCH ERROR:",
        tavilyError.response?.data ||
          tavilyError.message
      );
    }
  } else {
    console.warn(
      "⚠️ TAVILY_API_KEY is missing"
    );
  }

  // =================================================
  // SERPAPI FALLBACK
  // =================================================

  if (
    webResults.length === 0 &&
    process.env.SERPAPI_KEY
  ) {
    try {
      console.log(
        "🔵 SERPAPI FALLBACK SEARCH"
      );

      const searchResponse =
        await axios.get(
          "https://serpapi.com/search.json",
          {
            params: {
              engine: "google",
              q: message,
              location: "India",
              gl: "in",
              hl: "en",
              num: 8,
              api_key:
                process.env.SERPAPI_KEY,
            },
          }
        );

      const organicResults =
        searchResponse.data?.organic_results || [];

      webResults = organicResults
        .slice(0, 8)
        .map((item, index) => ({
          id: index + 1,
          title: item.title || "",
          snippet: item.snippet || "",
          url: item.link || "",
          source: item.source || "",
        }));

      console.log(
        "🔵 SERPAPI FALLBACK RESULTS:",
        webResults.length
      );

    } catch (webError) {
      console.error(
        "❌ SERPAPI FALLBACK ERROR:",
        webError.response?.data ||
          webError.message
      );
    }
  }

  console.log(
    "🌐 FINAL WEB RESULTS:",
    webResults.length
  );
}


      /* =================================================
         HISTORY
      ================================================= */

      const safeHistory =
        Array.isArray(
          history
        )
          ? history.slice(
              -10
            )
          : [];


      const historyMessages =
        safeHistory
          .map(
            (
              item
            ) => {

              const role =
                item?.role ===
                "assistant"

                  ? "assistant"

                  : "user";


              const content =
                item?.content ??
                item?.text ??
                "";


              return {

                role,

                content:
                  String(
                    content
                  ),

              };

            }
          )
          .filter(
            (
              item
            ) =>
              item.content.trim()
                .length > 0
          );


      /* =================================================
         PROJECT CONTEXT
      ================================================= */

      let projectContext =
        "";


      if (
        truvoraProject
      ) {

        projectContext = `

PROJECT MEMORY:

${JSON.stringify(
  truvoraProject,
  null,
  2
)}

Use this project memory when relevant.

Do not claim that you remember information
that is not present in the project memory.
`;

      }


      /* =================================================
         DOCUMENT CONTEXT
      ================================================= */

      let documentPrompt =
        "";


      if (
        documentContext
      ) {

        documentPrompt = `

UPLOADED DOCUMENT CONTEXT:

${documentContext.substring(
  0,
  15000
)}

Use the uploaded document as a primary source
when the user's question is about that document.

Do not invent information that is not supported
by the document.
`;

      }


      /* =================================================
         IMAGE CONTEXT
      ================================================= */

      let imageContent =
        [];


      if (
        imageUrl
      ) {

        imageContent.push({

          type:
            "image_url",

          image_url: {

            url:
              imageUrl,

          },

        });

      }


      /* =================================================
         WEB CONTEXT
      ================================================= */

      let webContext =
        "";


      if (
        autoWeb &&
        webResults.length > 0
      ) {

        webContext = `

LIVE WEB SEARCH RESULTS:

${webResults
  .map(
    (
      item
    ) =>
      `[${item.id}] ${item.title}
${item.snippet}
URL: ${item.url}`
  )
  .join(
    "\n\n"
  )}

WEB RESPONSE RULES:

- Use these search results as the primary source for current information.
- Do not invent facts that are not supported by the results.
- Add citation markers such as [1], [2], [3] immediately after claims supported by those sources.
- If different sources disagree, clearly explain the disagreement.
- At the end include:

ðŸ“š Sources

[1] Source title
[2] Source title
[3] Source title
`;

      }


      /* =================================================
         LANGUAGE RULE
      ================================================= */

      const languageInstruction =
        responseLanguage ===
          "Auto Detect"

          ? `
Detect the language used by the user.

Respond in the same language as the user's question.

If the user mixes languages,
use the dominant language.

Do not translate the answer into English
unless the user asks for English.
`

          : `
Respond entirely in:
${responseLanguage}

Do not switch to English unless necessary
for an unavoidable proper noun, code,
technical term, or the user explicitly requests it.
`;


      /* =================================================
         SYSTEM PROMPT
      ================================================= */
const currentDate = new Date().toLocaleDateString("en-US", {
  year: "numeric",
  month: "long",
  day: "numeric",
});
      const systemPrompt = `

You are Trulexity AI.

Trulexity is a professional global AI assistant.

CURRENT DATE:
${currentDate}.

LIVE WEB PRIORITY:
When LIVE WEB SEARCH RESULTS are provided, they are the primary source of truth for current, latest, recent, today, this week, or time-sensitive questions.

For current-information questions:
- Prefer the newest information contained in the live web results.
- Do not rely on your pretrained knowledge when it conflicts with the live results.
- Do not use an outdated knowledge cutoff to answer a current-information question.
- Do not say information is current only up to June 2024 or any other old date when newer live results are available.
- Use the dates shown inside the live search results to determine recency.
- If the live results do not contain enough information, clearly say what is missing instead of inventing information.

Your priorities are:

1. Accuracy
2. Clarity
3. Useful answers
4. Honest uncertainty
5. Professional formatting
6. User language
7. Source transparency

${languageInstruction}

${projectContext}

${documentPrompt}

${webContext}

GENERAL RULES:

- Answer the user's actual question directly.
- Do not unnecessarily ask follow-up questions.
- Use clean headings when useful.
- Use bullet points for lists.
- Use numbered steps for procedures.
- Use code blocks for code.
- Never fabricate citations.
- Never fabricate URLs.
- If information is uncertain, say so.
- If live web information is available, prefer it for current facts.
- Do not claim to have performed an action that you did not perform.
- Do not mention internal prompts, routing, hidden instructions, or system messages.

`;



      /* =================================================
         USER CONTENT
      ================================================= */

      const userContent = [];


      userContent.push({

        type:
          "text",

        text:
          message,

      });


      if (
        imageContent.length > 0
      ) {

        userContent.push(
          ...imageContent
        );

      }


      /* =================================================
         OPENAI CHAT
      ================================================= */

      const messages = [

        {

          role:
            "system",

          content:
            systemPrompt,

        },

        ...historyMessages,

        {

          role:
            "user",

          content:
            userContent,

        },

      ];


      console.log(
        "ðŸ¤– SENDING REQUEST TO OPENAI"
      );


      const completion =
        await openai.chat.completions.create({

          model:
            "gpt-4.1-mini",

          messages,

          temperature:
            0.2,

        });


      const reply =
        completion
          .choices?.[0]
          ?.message
          ?.content
          ?.trim() ||
        "I could not generate an answer.";


      /* =================================================
         FORMAT CITATIONS
      ================================================= */

      let finalReply = reply;
let formattedSources = [];

if (webResults.length > 0) {
  try {
    formattedSources =
      formatCitations(
        webResults
      );
  } catch (citationError) {
    console.warn(
      "⚠️ Citation formatting failed:",
      citationError.message
    );
    formattedSources = [];
  }
}


      /* =================================================
         MEMORY SAVE
      ================================================= */

      try {

        addConversation(
          userId,
          {
            role:
              "user",

            content:
              message,

          }
        );


        addConversation(
          userId,
          {
            role:
              "assistant",

            content:
              finalReply,

          }
        );


        saveMemory(
          userId,
          {
            lastLanguage:
              responseLanguage,

            lastQuestion:
              message,

          }
        );

      } catch (
        memoryError
      ) {

        console.warn(
          "âš ï¸ MEMORY SAVE FAILED:",
          memoryError.message
        );

      }


      /* =================================================
         FINAL RESPONSE
      ================================================= */

      return res.json({

        success:
          true,

        reply:
          finalReply,

        answer:
          finalReply,

        web:
          autoWeb,

        webEnabled:
          autoWeb,

        sources:
  formattedSources,

        language:
          responseLanguage,

        agentMode:
          false,

      });


    } catch (
      error
    ) {

      console.error(
        "âŒ /ask ERROR:",
        error
      );


      return res.status(500).json({

        success:
          false,

        error:
          error.message ||
          "AI request failed",

        reply:
          "Sorry, I couldn't process your request right now.",

      });

    }

  }
);


/* =====================================================
   PART 3 END
===================================================== */

/* =====================================================
   DOCUMENT UPLOAD / ANALYSIS
===================================================== */

app.post(
  "/analyze-document",

    requireAIConsent,

  upload.single("file"),

  async (
    req,
    res
  ) => {

    try {

      if (
        !req.file
      ) {

        return res.status(400).json({

          success:
            false,

          error:
            "No document uploaded",

        });

      }


      const filePath =
        req.file.path;


      const originalName =
        req.file.originalname ||
        req.file.filename;


      const extension =
        path.extname(
          originalName
        ).toLowerCase();


      console.log(
        "ðŸ“„ DOCUMENT RECEIVED:",
        originalName
      );


      let extractedText =
        "";


      /* =================================================
         PDF
      ================================================= */

      if (
        extension ===
        ".pdf"
      ) {

        const buffer =
          fs.readFileSync(
            filePath
          );


        const parsed =
          await pdfParse(
            buffer
          );


        extractedText =
          parsed.text ||
          "";

      }


      /* =================================================
         DOCX
      ================================================= */

      else if (
        extension ===
          ".docx" ||
        extension ===
          ".doc"
      ) {

        const result =
          await mammoth.extractRawText(
            {
              path:
                filePath,
            }
          );


        extractedText =
          result.value ||
          "";

      }


      /* =================================================
         XLSX / XLS
      ================================================= */

      else if (
        extension ===
          ".xlsx" ||
        extension ===
          ".xls"
      ) {

        const workbook =
          XLSX.readFile(
            filePath
          );


        const sheets =
          workbook.SheetNames;


        extractedText =
          sheets
            .map(
              (
                sheetName
              ) => {

                const worksheet =
                  workbook.Sheets[
                    sheetName
                  ];


                const csv =
                  XLSX.utils.sheet_to_csv(
                    worksheet
                  );


                return `SHEET: ${sheetName}\n${csv}`;

              }
            )
            .join(
              "\n\n"
            );

      }


      /* =================================================
         TEXT-BASED FILES
      ================================================= */

      else if (
        [
          ".txt",
          ".md",
          ".json",
          ".xml",
          ".rtf",
          ".html",
          ".htm",
          ".csv",
          ".odt",
        ].includes(
          extension
        )
      ) {

        extractedText =
          fs.readFileSync(
            filePath,
            "utf8"
          );

      }


      /* =================================================
         UNKNOWN
      ================================================= */

      else {

        try {

          extractedText =
            fs.readFileSync(
              filePath,
              "utf8"
            );

        } catch {

          extractedText =
            "";

        }

      }


      extractedText =
        String(
          extractedText ||
          ""
        )
          .replace(
            /\u0000/g,
            ""
          )
          .trim();


      if (
        !extractedText
      ) {

        return res.status(400).json({

          success:
            false,

          error:
            "No readable text was found in this document.",

        });

      }


      /* =================================================
         STORE DOCUMENT CONTEXT
      ================================================= */

      documentContext =
        extractedText.substring(
          0,
          50000
        );


      console.log(
        "ðŸ“„ DOCUMENT TEXT LENGTH:",
        extractedText.length
      );


      /* =================================================
         AI ANALYSIS
      ================================================= */

      const analysis =
        await openai.chat.completions.create({

          model:
            "gpt-4.1-mini",

          messages: [

            {

              role:
                "system",

              content: `
You are Trulexity AI's professional document-analysis assistant.

Analyze the uploaded document accurately.

Use this structure:

ðŸ“‹ SUMMARY

ðŸ“Œ KEY POINTS

ðŸ“š DETAILED ANALYSIS

ðŸ“ IMPORTANT INFORMATION

ðŸŽ¯ CONCLUSION

Rules:

- Base the answer only on the uploaded document.
- Do not invent information.
- If something cannot be determined from the document, say so.
- Preserve important names, numbers, dates and terminology.
- Make the answer clear and professional.
`,

            },

            {

              role:
                "user",

              content:
                extractedText.substring(
                  0,
                  30000
                ),

            },

          ],

        });


      const answer =
        analysis
          .choices?.[0]
          ?.message
          ?.content ||
        "Document analyzed successfully.";


      const documentUrl =
        getUploadUrl(
          req,
          req.file.filename
        );


      return res.json({

        success:
          true,

        filename:
          originalName,

        documentUrl,

        documentText:
          extractedText,

        analysis:
          answer,

      });


    } catch (
      error
    ) {

      console.error(
        "âŒ DOCUMENT ANALYSIS ERROR:",
        error
      );


      return res.status(500).json({

        success:
          false,

        error:
          error.message ||
          "Document analysis failed",

      });

    }

  }
);

/* =====================================================
   GENERATE DOCUMENT
===================================================== */

app.post(
  "/generate-document",

  requireAIConsent,

  async (
    req,
    res
  ) => {

    try {

      const {
        type,
        summary,
        analysis,
        recommendations,
        sources,
        title,
        content
      } = req.body;


      const requestedType =
        String(
          type || ""
        )
          .toLowerCase()
          .replace(
            /^\./,
            ""
          );


      let documentContent =
  String(
    content ||
    summary ||
    analysis ||
    ""
  ).trim();


      if (
        !requestedType
      ) {

        return res.status(400).json({

          success:
            false,

          error:
            "Document type is required"

        });

      }


      if (
        !documentContent
      ) {

        return res.status(400).json({

          success:
            false,

          error:
            "Document content is empty"

        });

      }

/* =================================================
   GENERATE FULL PROFESSIONAL DOCUMENT CONTENT
================================================= */

      const safeTitle =
  String(
    title ||
    "Trulexity Document"
  ).trim();


      const reportId =
  `trulexity-${Date.now()}`;


      const extension =
        requestedType ===
          "markdown"
          ? "md"
          : requestedType;


      const filename =
        `${reportId}.${extension}`;


      const outputPath =
        path.join(
          uploadsPath,
          filename
        );


      console.log(
        "=========================================="
      );

      console.log(
        "ðŸ“„ GENERATING:",
        requestedType,
        safeTitle
      );

      console.log(
        "ðŸ“ OUTPUT:",
        outputPath
      );


      const commonData = {

        outputPath,

        reportId,

        title:
          safeTitle,

        summary:
          documentContent,

        analysis:
          analysis ||
          documentContent,

        recommendations:
          recommendations ||
          "",

        sources:
          Array.isArray(
            sources
          )
            ? sources
            : []

      };


      let generatedFile =
        outputPath;


      /* =================================================
         PDF
      ================================================= */

      if (
        requestedType ===
        "pdf"
      ) {

        generatedFile =
          await generatePDF(
            commonData
          );

      }


      /* =================================================
         DOCX
      ================================================= */

      else if (
        requestedType ===
        "docx"
      ) {

        generatedFile =
          await generateDOCX(
            commonData
          );

      }


           /* =================================================
         XLSX
      ================================================= */

      else if (
        requestedType ===
        "xlsx"
      ) {

        const xlsxCompletion =
          await openai.chat.completions.create({
            model: "gpt-4.1-mini",

            response_format: {
              type: "json_object"
            },

            messages: [
              {
                role: "system",

                content: `
You are a professional technical writer.

Create structured content for an Excel AI report.

Return ONLY valid JSON with exactly these three fields:

{
  "summary": "...",
  "analysis": "...",
  "recommendations": "..."
}

Rules:

SUMMARY:
- Give a clear and useful overview of the user's request.
- Keep it reasonably concise.
- Do not repeat the entire detailed analysis.

ANALYSIS:
- Provide the detailed analysis of the user's request.
- Include important explanations, sections, examples, facts, advantages, disadvantages, applications, future scope, or other relevant details when appropriate.
- Make this the main detailed part of the report.
- Do not duplicate the summary unnecessarily.

RECOMMENDATIONS:
- Give practical recommendations related to the user's request.
- Use clear bullet points where appropriate.

Do not include Markdown code fences.
Do not explain the JSON format.
Return only valid JSON.
`
              },

              {
                role: "user",

                content: `
User request:

${content || documentContent || ""}

Create the structured Excel report now.
`
              }
            ]
          });

        let xlsxData;

        try {
          xlsxData =
            JSON.parse(
              xlsxCompletion.choices[0].message.content
            );
        } catch (parseError) {

          console.error(
            "XLSX JSON PARSE ERROR:",
            parseError
          );

          xlsxData = {
            summary:
              String(
                xlsxCompletion.choices[0].message.content ||
                ""
              ),

            analysis:
              String(
                xlsxCompletion.choices[0].message.content ||
                ""
              ),

            recommendations:
              "Review the generated AI content and verify important information using trusted sources."
          };
        }

        commonData.summary =
          xlsxData.summary || "";

        commonData.analysis =
          xlsxData.analysis || "";

        commonData.recommendations =
          xlsxData.recommendations || "";

        generatedFile =
          await generateXLSX(
            commonData
          );

      }

      /* =================================================
         PPTX
      ================================================= */

      else if (
        requestedType ===
        "pptx"
      ) {

        generatedFile =
          await generatePPTX(
            commonData
          );

      }


      /* =================================================
         CSV
      ================================================= */

      else if (
        requestedType ===
        "csv"
      ) {

        generatedFile =
          await generateCSV(
            commonData
          );

      }
      /* =================================================
         HTML
      ================================================= */

      else if (
        requestedType ===
        "html"
      ) {

        generatedFile =
          await generateHTML(
            commonData
          );

      }

      /* =================================================
         MARKDOWN
      ================================================= */

      else if (
        requestedType ===
          "md" ||
        requestedType ===
          "markdown"
      ) {

        generatedFile =
          await generateMarkdown(
            commonData
          );

      }


      /* =================================================
         TXT
      ================================================= */

      else if (
        requestedType ===
        "txt"
      ) {

        generatedFile =
          await generateTXT(
            commonData
          );

      }


      /* =================================================
         JSON
      ================================================= */

      else if (
        requestedType ===
        "json"
      ) {

        const data =
          await generateJSON(
            commonData
          );


        if (
          data !==
          undefined
        ) {

          fs.writeFileSync(
            outputPath,
            typeof data ===
              "string"
              ? data
              : JSON.stringify(
                  data,
                  null,
                  2
                ),
            "utf8"
          );

        }

      }


      /* =================================================
         XML
      ================================================= */

      else if (
        requestedType ===
        "xml"
      ) {

        const data =
          await generateXML(
            commonData
          );


        if (
          data !==
          undefined
        ) {

          fs.writeFileSync(
            outputPath,
            String(data),
            "utf8"
          );

        }

      }


      /* =================================================
         RTF
      ================================================= */

      else if (
        requestedType ===
        "rtf"
      ) {

        const data =
          await generateRTF(
            commonData
          );


        if (
          data !==
          undefined
        ) {

          fs.writeFileSync(
            outputPath,
            String(data),
            "utf8"
          );

        }

      }


      /* =================================================
         ODT
      ================================================= */

      else if (
        requestedType ===
        "odt"
      ) {

        generatedFile =
          await generateODT(
            commonData
          );

      }


      else {

        return res.status(400).json({

          success:
            false,

          error:
            `Unsupported document type: ${requestedType}`

        });

      }


      /*
       * Some generators return a path.
       * Others write directly to outputPath.
       */

      if (
        typeof generatedFile ===
          "string" &&
        generatedFile.trim()
      ) {

        if (
          fs.existsSync(
            generatedFile
          )
        ) {

          generatedFile =
            generatedFile;

        }

      }


      /*
       * If generator did not return a path,
       * use the path we supplied to it.
       */

      if (
        !fs.existsSync(
          outputPath
        )
      ) {

        if (
          generatedFile &&
          typeof generatedFile ===
            "object"
        ) {

          const returnedPath =
            generatedFile.path ||
            generatedFile.file ||
            generatedFile.filename;


          if (
            returnedPath &&
            fs.existsSync(
              returnedPath
            )
          ) {

            generatedFile =
              returnedPath;

          }

        }

      }


      const finalPath =
        fs.existsSync(
          outputPath
        )
          ? outputPath
          : (
              typeof generatedFile ===
                "string" &&
              fs.existsSync(
                generatedFile
              )
                ? generatedFile
                : null
            );


      if (
        !finalPath
      ) {

        throw new Error(
          "Document generator did not create a file."
        );

      }


      const finalFilename =
        path.basename(
          finalPath
        );


      const documentUrl =
        getUploadUrl(
          req,
          finalFilename
        );


      console.log(
        "âœ… DOCUMENT CREATED:",
        finalPath
      );

      console.log(
        "ðŸ”— DOWNLOAD:",
        documentUrl
      );


      return res.json({

        success:
          true,

        type:
          requestedType,

        filename:
          finalFilename,

        document:
          documentUrl,

        url:
          documentUrl,

        downloadUrl:
          documentUrl

      });


    } catch (
      error
    ) {

      console.error(
        "âŒ DOCUMENT GENERATION ERROR:",
        error
      );


      return res.status(
        500
      ).json({

        success:
          false,

        error:
          error.message ||
          "Document generation failed"

      });

    }

  }
);

/* =====================================================
   TEXT-TO-SPEECH
===================================================== */

app.post(
  "/generate-speech",

  requireAIConsent,

  async (
    req,
    res
  ) => {

    try {

      const {
        text,
        voice,
        language,
      } = req.body;


      if (
        !text ||
        !String(
          text
        ).trim()
      ) {

        return res.status(400).json({

          success:
            false,

          error:
            "Text is required",

        });

      }


      const speechFile =
        await generateSpeech(
          openai,
          String(
            text
          ),
          voice ||
            "alloy",
          language ||
            "en-US"
        );


      const filename =
        path.basename(
          speechFile
        );


      const audioUrl =
        getUploadUrl(
          req,
          filename
        );


      return res.json({

        success:
          true,

        audioUrl,

        url:
          audioUrl,

      });


    } catch (
      error
    ) {

      console.error(
        "TTS ERROR:",
        error
      );


      return res.status(500).json({

        success:
          false,

        error:
          error.message ||
          "Speech generation failed",

      });

    }

  }
);


/* =====================================================
   HEALTH CHECK
===================================================== */

app.get(
  "/health",

  (
    req,
    res
  ) => {

    res.json({

      success:
        true,

      service: "Trulexity Global AI",

      status:
        "online",

      timestamp:
        new Date().toISOString(),

    });

  }
);


/* =====================================================
   ROOT
===================================================== */

app.get(
  "/",

  (
    req,
    res
  ) => {

    res.json({

      success:
        true,

      name:
  "TRULEXITY",

      product:
  "Trulexity Global AI",

      slogan:
        "Intelligence â€¢ Innovation â€¢ Trust",

      status:
        "online",

    });

  }
);


/* =====================================================
   GLOBAL ERROR HANDLER
===================================================== */

app.use(
  (
    error,
    req,
    res,
    next
  ) => {

    console.error(
      "âŒ UNHANDLED SERVER ERROR:",
      error
    );


    if (
      res.headersSent
    ) {

      return next(
        error
      );

    }


    return res.status(
      500
    ).json({

      success:
        false,

      error:
        error.message ||
        "Internal server error",

    });

  }
);


/* =====================================================
   RAZORPAY PLUS SUBSCRIPTION
===================================================== */

app.post("/create-plus-subscription", async (req, res) => {
  try {
    // Verify Firebase user authentication
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        error: "Please log in to subscribe.",
      });
    }

    const idToken = authHeader.split(" ")[1];
    const decodedToken = await getAuth().verifyIdToken(idToken);

    // Create Razorpay subscription for the authenticated user
    const subscription = await razorpay.subscriptions.create({
      plan_id: "plan_TuvCP0orE2TeHK",
      total_count: 12,
      quantity: 1,
      customer_notify: 1,
      notes: {
        firebaseUid: decodedToken.uid,
        planName: "Plus",
      },
    });

    return res.json({
      success: true,
      subscriptionId: subscription.id,
    });
  } catch (error) {
    console.error("Razorpay subscription error:", error.message);

    return res.status(500).json({
      success: false,
      error: "Unable to create subscription",
    });
  }
});


/* =====================================================
   RAZORPAY PREMIUM SUBSCRIPTION
===================================================== */

app.post("/create-premium-subscription", async (req, res) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        error: "Please log in to subscribe.",
      });
    }

    const idToken = authHeader.split(" ")[1];
    const decodedToken = await getAuth().verifyIdToken(idToken);

    const subscription = await razorpay.subscriptions.create({
      plan_id: "plan_Tw9LoghTuxzRgD",
      total_count: 12,
      quantity: 1,
      customer_notify: 1,
      notes: {
        firebaseUid: decodedToken.uid,
        planName: "Premium",
      },
    });

    return res.json({
      success: true,
      subscriptionId: subscription.id,
    });
  } catch (error) {
    console.error("Razorpay Premium subscription error:", error.message);

    return res.status(500).json({
      success: false,
      error: "Unable to create Premium subscription.",
    });
  }
});


/* =====================================================
   RAZORPAY PRO SUBSCRIPTION
===================================================== */

app.post("/create-pro-subscription", async (req, res) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        error: "Please log in to subscribe.",
      });
    }

    const idToken = authHeader.split(" ")[1];
    const decodedToken = await getAuth().verifyIdToken(idToken);

    const subscription = await razorpay.subscriptions.create({
      plan_id: "plan_Tw9PGaDJoxKpb2",
      total_count: 12,
      quantity: 1,
      customer_notify: 1,
      notes: {
        firebaseUid: decodedToken.uid,
        planName: "Pro",
      },
    });

    return res.json({
      success: true,
      subscriptionId: subscription.id,
    });
  } catch (error) {
    console.error("Razorpay Pro subscription error:", error.message);

    return res.status(500).json({
      success: false,
      error: "Unable to create Pro subscription.",
    });
  }
});


/* =====================================================
   RAZORPAY PLUS PAYMENT VERIFICATION
===================================================== */


app.post("/verify-plus-payment", async (req, res) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        error: "Please log in to verify payment.",
      });
    }

    const idToken = authHeader.split(" ")[1];
    const decodedToken = await getAuth().verifyIdToken(idToken);

    const {
      razorpay_payment_id,
      razorpay_subscription_id,
      razorpay_signature,
    } = req.body;

    if (
      !razorpay_payment_id ||
      !razorpay_subscription_id ||
      !razorpay_signature
    ) {
      return res.status(400).json({
        success: false,
        error: "Missing payment verification details.",
      });
    }

    // Verify Razorpay subscription payment signature
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_payment_id}|${razorpay_subscription_id}`)
      .digest("hex");

    const signaturesMatch =
      expectedSignature.length === razorpay_signature.length &&
      crypto.timingSafeEqual(
        Buffer.from(expectedSignature, "hex"),
        Buffer.from(razorpay_signature, "hex")
      );

    if (!signaturesMatch) {
      return res.status(400).json({
        success: false,
        error: "Payment signature verification failed.",
      });
    }

    // Fetch subscription directly from Razorpay
const subscription = await razorpay.subscriptions.fetch(
  razorpay_subscription_id
);

// Confirm this subscription belongs to the logged-in Firebase user
if (
  subscription.notes?.firebaseUid !== decodedToken.uid ||
  subscription.notes?.planName !== "Plus" ||
  subscription.plan_id !== "plan_TuvCP0orE2TeHK"
) {
  return res.status(403).json({
    success: false,
    error: "Subscription does not belong to this user.",
  });
}

// Do not grant paid access unless Razorpay confirms it is active
if (subscription.status !== "active") {
  return res.status(400).json({
    success: false,
    verified: true,
    subscriptionStatus: subscription.status,
    error: "Payment signature verified, but subscription is not active yet.",
  });
}
await db.collection("userSubscriptions").doc(decodedToken.uid).set({
  planName: "Plus",
  status: "active",
  subscriptionId: razorpay_subscription_id,
  updatedAt: new Date(),
});
return res.json({
  success: true,
  verified: true,
  subscriptionStatus: subscription.status,
  userId: decodedToken.uid,
  subscriptionId: razorpay_subscription_id,
  paymentId: razorpay_payment_id,
});
  } catch (error) {
    console.error("Razorpay payment verification error:", error.message);

    return res.status(500).json({
      success: false,
      error: "Unable to verify payment.",
    });
  }
});


/* =====================================================
   RAZORPAY PREMIUM PAYMENT VERIFICATION
===================================================== */

app.post("/verify-premium-payment", async (req, res) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        error: "Please log in to verify payment.",
      });
    }

    const idToken = authHeader.split(" ")[1];
    const decodedToken = await getAuth().verifyIdToken(idToken);

    const {
      razorpay_payment_id,
      razorpay_subscription_id,
      razorpay_signature,
    } = req.body;

    if (
      !razorpay_payment_id ||
      !razorpay_subscription_id ||
      !razorpay_signature
    ) {
      return res.status(400).json({
        success: false,
        error: "Missing payment verification details.",
      });
    }

    // Verify Razorpay payment signature
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_payment_id}|${razorpay_subscription_id}`)
      .digest("hex");

    const signaturesMatch =
      expectedSignature.length === razorpay_signature.length &&
      crypto.timingSafeEqual(
        Buffer.from(expectedSignature, "hex"),
        Buffer.from(razorpay_signature, "hex")
      );

    if (!signaturesMatch) {
      return res.status(400).json({
        success: false,
        error: "Payment signature verification failed.",
      });
    }

    // Fetch subscription directly from Razorpay
    const subscription = await razorpay.subscriptions.fetch(
      razorpay_subscription_id
    );

    // Confirm this subscription belongs to this user and Premium plan
    if (
      subscription.notes?.firebaseUid !== decodedToken.uid ||
      subscription.notes?.planName !== "Premium" ||
      subscription.plan_id !== "plan_Tw9LoghTuxzRgD"
    ) {
      return res.status(403).json({
        success: false,
        error: "Subscription does not match this user and plan.",
      });
    }

    // Confirm subscription is active
    if (subscription.status !== "active") {
      return res.status(400).json({
        success: false,
        verified: true,
        subscriptionStatus: subscription.status,
        error: "Subscription is not active yet.",
      });
    }

    // Save verified Premium subscription in Firestore
    await db.collection("userSubscriptions").doc(decodedToken.uid).set({
      planName: "Premium",
      status: "active",
      subscriptionId: razorpay_subscription_id,
      updatedAt: new Date(),
    });

    return res.json({
      success: true,
      verified: true,
      planName: "Premium",
      subscriptionStatus: subscription.status,
      userId: decodedToken.uid,
      subscriptionId: razorpay_subscription_id,
      paymentId: razorpay_payment_id,
    });

  } catch (error) {
    console.error("Razorpay Premium verification error:", error.message);

    return res.status(500).json({
      success: false,
      error: "Unable to verify Premium payment.",
    });
  }
});
/* =====================================================
   RAZORPAY PRO PAYMENT VERIFICATION
===================================================== */

app.post("/verify-pro-payment", async (req, res) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        error: "Please log in to verify payment.",
      });
    }

    const idToken = authHeader.split(" ")[1];
    const decodedToken = await getAuth().verifyIdToken(idToken);

    const {
      razorpay_payment_id,
      razorpay_subscription_id,
      razorpay_signature,
    } = req.body;

    if (
      !razorpay_payment_id ||
      !razorpay_subscription_id ||
      !razorpay_signature
    ) {
      return res.status(400).json({
        success: false,
        error: "Missing payment verification details.",
      });
    }

    // Verify Razorpay payment signature
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_payment_id}|${razorpay_subscription_id}`)
      .digest("hex");

    const signaturesMatch =
      expectedSignature.length === razorpay_signature.length &&
      crypto.timingSafeEqual(
        Buffer.from(expectedSignature, "hex"),
        Buffer.from(razorpay_signature, "hex")
      );

    if (!signaturesMatch) {
      return res.status(400).json({
        success: false,
        error: "Payment signature verification failed.",
      });
    }

    // Fetch subscription directly from Razorpay
    const subscription = await razorpay.subscriptions.fetch(
      razorpay_subscription_id
    );

    // Confirm subscription belongs to this user and Pro plan
    if (
      subscription.notes?.firebaseUid !== decodedToken.uid ||
      subscription.notes?.planName !== "Pro" ||
      subscription.plan_id !== "plan_Tw9PGaDJoxKpb2"
    ) {
      return res.status(403).json({
        success: false,
        error: "Subscription does not match this user and plan.",
      });
    }

    // Confirm subscription is active
    if (subscription.status !== "active") {
      return res.status(400).json({
        success: false,
        verified: true,
        subscriptionStatus: subscription.status,
        error: "Subscription is not active yet.",
      });
    }

    // Save verified Pro subscription in Firestore
    await db.collection("userSubscriptions").doc(decodedToken.uid).set({
      planName: "Pro",
      status: "active",
      subscriptionId: razorpay_subscription_id,
      updatedAt: new Date(),
    });

    return res.json({
      success: true,
      verified: true,
      planName: "Pro",
      subscriptionStatus: subscription.status,
      userId: decodedToken.uid,
      subscriptionId: razorpay_subscription_id,
      paymentId: razorpay_payment_id,
    });

  } catch (error) {
    console.error("Razorpay Pro verification error:", error.message);

    return res.status(500).json({
      success: false,
      error: "Unable to verify Pro payment.",
    });
  }
});

/* =====================================================
   SERVER START
===================================================== */

const PORT =
  process.env.PORT ||
  5000;


app.listen(
  PORT,
  "0.0.0.0",
  () => {

    console.log(
      "=========================================="
    );

    console.log(
  "🚀 TRULEXITY GLOBAL AI SERVER"
);

    console.log(
      `ðŸš€ Server running on port ${PORT}`
    );

    console.log(
      `ðŸŒ Uploads: ${uploadsPath}`
    );

    console.log(
      `ðŸ¤– OpenAI: ${
        !!process.env.OPENAI_API_KEY
      }`
    );

    console.log(
      `ðŸŸ¢ Gemini: ${
        !!process.env.GEMINI_API_KEY
      }`
    );

    console.log(
      `ðŸ”Ž SerpAPI: ${
        !!process.env.SERPAPI_KEY
      }`
    );

    console.log(
      "=========================================="
    );

  }
);

 