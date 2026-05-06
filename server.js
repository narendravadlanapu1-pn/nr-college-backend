const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const dotenv = require("dotenv");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const dns = require("dns");

dotenv.config();

dns.setServers(['1.1.1.1', '8.8.8.8']);

const app = express();
app.use(cors());
app.use(express.json());

// ─── MongoDB Connection ───────────────────────────────────────
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Connected"))
  .catch(err => console.log(err));

// ─── SCHEMAS ──────────────────────────────────────────────────

// User Schema
const userSchema = new mongoose.Schema({
  name: String,
  email: { type: String, unique: true },
  password: String,
  phone: String
});
const User = mongoose.model("User", userSchema);

// Chat History Schema — saves every text message
const chatMessageSchema = new mongoose.Schema({
  userId:    { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  userName:  { type: String, default: "Guest" },
  userEmail: { type: String, default: "" },
  message:   { type: String, required: true },
  reply:     { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});
const ChatMessage = mongoose.model("ChatMessage", chatMessageSchema);

// Voice Call Log Schema — saves every Vapi call
const callLogSchema = new mongoose.Schema({
  callId:      { type: String, default: "" },
  assistantId: { type: String, default: "" },
  type:        { type: String, default: "" },
  status:      { type: String, default: "ended" },
  startedAt:   { type: Date },
  endedAt:     { type: Date },
  durationSec: { type: Number, default: 0 },
  summary:     { type: String, default: "" },
  transcript:  { type: String, default: "" },
  callerPhone: { type: String, default: "" },
  endReason:   { type: String, default: "" },
  createdAt:   { type: Date, default: Date.now }
});
const CallLog = mongoose.model("CallLog", callLogSchema);

// ─── AUTH MIDDLEWARE ──────────────────────────────────────────
const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    req.userId    = null;
    req.userName  = "Guest";
    req.userEmail = "";
    return next();
  }
  try {
    const token   = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.userId    = decoded.id;
    next();
  } catch {
    req.userId    = null;
    req.userName  = "Guest";
    req.userEmail = "";
    next();
  }
};

// ─── REGISTER ─────────────────────────────────────────────────
app.post("/api/auth/register", async (req, res) => {
  try {
    const { name, email, password, phone } = req.body;

    if (!name || !email || !password)
      return res.status(400).json({ message: "All fields required" });

    const exist = await User.findOne({ email });
    if (exist)
      return res.status(400).json({ message: "User already exists" });

    const hash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, password: hash, phone });
    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET);

    res.json({
      token,
      user: { _id: user._id, name: user.name, email: user.email, phone: user.phone }
    });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: "Register failed" });
  }
});

// ─── LOGIN ────────────────────────────────────────────────────
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: "User not found" });

    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(400).json({ message: "Wrong password" });

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET);

    res.json({
      token,
      user: { _id: user._id, name: user.name, email: user.email, phone: user.phone }
    });
  } catch (err) {
    console.log(err);
    res.status(500).json({ message: "Login failed" });
  }
});

// ─── CHAT KNOWLEDGE BASE ──────────────────────────────────────
const knowledgeBase = [
  {
    keywords: ["course", "courses", "program", "programs", "offer", "branch", "branches", "study"],
    answer: "NR College offers the following programs:\n\n🎓 B.Tech (4 years):\n- CSE (180 seats)\n- ECE (120 seats)\n- AI & DS (60 seats)\n- ME (60 seats)\n- CE (60 seats)\n- IT (120 seats)\n\n🎓 M.Tech (2 years):\n- Computer Science (30 seats)\n- VLSI Design (18 seats)\n- Structural Engineering (18 seats)\n\n🎓 MBA (2 years): Finance, Marketing, HR, IT (60 seats)"
  },
  {
    keywords: ["fee", "fees", "tuition", "cost", "price", "charges", "structure"],
    answer: "NR College Fee Structure:\n\n💰 B.Tech: ₹1,50,000 per year\n- Day Scholar total: ₹1,70,000/year\n- Hosteller total: ₹2,50,000/year\n\n💰 M.Tech: ₹1,00,000 per year\n\nContact: NRCollege.NR@gmail.com | 9063841649"
  },
  {
    keywords: ["placement", "placements", "job", "jobs", "recruit", "company", "companies", "salary", "package"],
    answer: "NR College Placements:\n\n✅ 92% placement rate\n✅ Top MNC recruiters\n✅ Dedicated placement cell\n✅ Regular campus drives\n\nFor details: NRCollege.NR@gmail.com"
  },
  {
    keywords: ["admission", "admissions", "apply", "application", "join", "enroll", "how to"],
    answer: "How to Apply to NR College:\n\n📋 Step 1: Contact us or visit campus\n📋 Step 2: Fill the application form\n📋 Step 3: Submit required documents\n📋 Step 4: Pay the admission fee\n📋 Step 5: Confirm your seat\n\n📞 Call: 9063841649\n📧 Email: NRCollege.NR@gmail.com"
  },
  {
    keywords: ["campus", "facility", "facilities", "hostel", "library", "lab", "labs", "sports", "infrastructure"],
    answer: "NR College Campus:\n\n🏫 25-acre campus in Hyderabad\n📚 Library with 50,000+ books\n🔬 Smart classrooms & advanced labs\n🏃 Sports complex\n🏠 Hostel facilities\n👨‍🏫 150+ experienced professors\n📊 Student-faculty ratio: 15:1"
  },
  {
    keywords: ["location", "address", "where", "hyderabad", "telangana", "situated", "located"],
    answer: "NR College Location:\n\n📍 Hyderabad, Telangana, India\n🏛️ Affiliated with JNTU Hyderabad\n✅ Approved by AICTE, New Delhi\n🏆 Top 50 engineering colleges in Telangana\n\nEstablished in 2005."
  },
  {
    keywords: ["contact", "phone", "email", "reach", "call", "number", "mail"],
    answer: "Contact NR College:\n\n📞 Phone: 9063841649\n📧 Email: NRCollege.NR@gmail.com\n📍 Hyderabad, Telangana\n\nAvailable Mon–Sat, 9 AM to 5 PM."
  },
  {
    keywords: ["rank", "ranking", "top", "best", "approved", "affiliated", "aicte", "jntu"],
    answer: "NR College Recognition:\n\n🏆 Top 50 engineering colleges in Telangana\n✅ Affiliated with JNTU Hyderabad\n✅ Approved by AICTE, New Delhi\n🎓 Established in 2005\n👨‍🏫 150+ experienced faculty"
  },
  {
    keywords: ["scholarship", "financial", "aid", "discount", "concession"],
    answer: "For scholarship and financial aid information, contact us directly:\n\n📞 Phone: 9063841649\n📧 Email: NRCollege.NR@gmail.com\n\nOur admissions team will guide you through all available options."
  },
  {
    keywords: ["cse", "computer science", "it", "information technology", "software", "coding", "ai", "artificial intelligence", "data science"],
    answer: "NR College CS Programs:\n\n💻 B.Tech CSE: 180 seats\n💻 B.Tech IT: 120 seats\n💻 B.Tech AI & DS: 60 seats\n💻 M.Tech CS: 30 seats\n\nCall 9063841649 for admission details!"
  },
  {
    keywords: ["ece", "electronics", "vlsi", "communication"],
    answer: "NR College ECE Programs:\n\n⚡ B.Tech ECE: 120 seats\n⚡ M.Tech VLSI Design: 18 seats\n\nState-of-the-art electronics labs.\n\nCall 9063841649 for more info!"
  },
  {
    keywords: ["mechanical", "civil", "me", "ce", "construction", "structural"],
    answer: "NR College Engineering Programs:\n\n🔧 B.Tech Mechanical: 60 seats\n🏗️ B.Tech Civil: 60 seats\n🏗️ M.Tech Structural Engineering: 18 seats\n\nCall 9063841649 for details!"
  },
  {
    keywords: ["mba", "management", "business", "finance", "marketing", "hr"],
    answer: "NR College MBA Program:\n\n🎓 Duration: 2 years\n📊 Specializations: Finance, Marketing, HR, IT\n💺 Seats: 60\n\nFor more details: 9063841649 | NRCollege.NR@gmail.com"
  },
  {
    keywords: ["hello", "hi", "hey", "good morning", "good afternoon", "good evening", "start", "help"],
    answer: "Hello! 👋 Welcome to NR College!\n\nI can help you with:\n📚 Courses & Programs\n💰 Fee Structure\n🎓 Admissions Process\n🏆 Placements\n🏫 Campus & Facilities\n📞 Contact Information\n\nWhat would you like to know?"
  }
];

const defaultAnswer = "Thank you for your question! For detailed information, please contact NR College:\n\n📞 Phone: 9063841649\n📧 Email: NRCollege.NR@gmail.com\n\nOur team is happy to assist you Monday–Saturday, 9 AM to 5 PM!";

const getBotReply = (message) => {
  const lowerMsg = message.toLowerCase();
  const matched = knowledgeBase.find(topic =>
    topic.keywords.some(keyword => lowerMsg.includes(keyword))
  );
  return matched ? matched.answer : defaultAnswer;
};

// ─── CHAT ROUTE — saves to MongoDB ───────────────────────────
app.post("/api/chat/message", authMiddleware, async (req, res) => {
  try {
    const { message } = req.body;

    if (!message || !message.trim())
      return res.status(400).json({ success: false, message: "Message is required" });

    const reply = getBotReply(message.trim());

    // Get user details if logged in
    let userName  = "Guest";
    let userEmail = "";
    if (req.userId) {
      const user = await User.findById(req.userId).select("name email");
      if (user) { userName = user.name; userEmail = user.email; }
    }

    // ✅ Save chat message to MongoDB
    await ChatMessage.create({
      userId: req.userId || null,
      userName,
      userEmail,
      message: message.trim(),
      reply
    });

    console.log(`💬 Chat saved — User: ${userName} | Q: ${message.trim()}`);

    res.json({ success: true, data: { message: reply } });

  } catch (err) {
    console.log(err);
    res.status(500).json({ success: false, message: "Chat failed" });
  }
});

// ─── GET CHAT HISTORY ────────────────────────────────────────
app.get("/api/chat/history", authMiddleware, async (req, res) => {
  try {
    const filter = req.userId ? { userId: req.userId } : {};
    const history = await ChatMessage.find(filter).sort({ createdAt: -1 }).limit(50);
    res.json({ success: true, data: history });
  } catch (err) {
    console.log(err);
    res.status(500).json({ success: false, message: "Failed to fetch history" });
  }
});

// ─── VAPI WEBHOOK — saves voice call logs to MongoDB ─────────
// In Vapi Dashboard → your Assistant → Advanced → Server URL
// Set it to: http://YOUR_SERVER_IP:5000/api/vapi/webhook
app.post("/api/vapi/webhook", async (req, res) => {
  try {
    const event = req.body;
    const type  = event?.message?.type;

    console.log("📞 Vapi webhook received:", type);

    // Save only when call ends
    if (type === "end-of-call-report") {
      const report = event.message;

      await CallLog.create({
        callId:      report?.call?.id                  || "",
        assistantId: report?.call?.assistantId         || "",
        type:        report?.call?.type                || "",
        status:      report?.call?.status              || "ended",
        startedAt:   report?.call?.startedAt           ? new Date(report.call.startedAt) : new Date(),
        endedAt:     report?.call?.endedAt             ? new Date(report.call.endedAt)   : new Date(),
        durationSec: report?.durationSeconds           || 0,
        summary:     report?.summary                   || "",
        transcript:  report?.transcript                || "",
        callerPhone: report?.call?.customer?.number    || "",
        endReason:   report?.endedReason               || ""
      });

      console.log(`📞 Call log saved — ID: ${report?.call?.id} | Duration: ${report?.durationSeconds}s`);
    }

    res.json({ success: true });

  } catch (err) {
    console.log("Webhook error:", err);
    res.status(500).json({ success: false });
  }
});

// ─── GET ALL CALL LOGS ────────────────────────────────────────
app.get("/api/vapi/calls", async (req, res) => {
  try {
    const calls = await CallLog.find().sort({ createdAt: -1 }).limit(50);
    res.json({ success: true, data: calls });
  } catch (err) {
    console.log(err);
    res.status(500).json({ success: false, message: "Failed to fetch calls" });
  }
});

// ─── Start Server ─────────────────────────────────────────────
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});