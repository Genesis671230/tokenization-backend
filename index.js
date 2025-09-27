const express = require("express");
const db = require("./db/config");
const route = require("./controllers/route");
const bodyParser = require("body-parser");
const cors = require("cors");
const port = 5001;
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { sendWhatsappMessage } = require("./utills/whatsAppMessage");
const { sendMail } = require("./utills/sendGridEmail");
const kycRoutes = require('./routes/kyc');
const tokenRoutes = require('./routes/tokenRoutes');
const claimRoutes = require('./routes/claimRoutes');
const investmentRoutes = require('./routes/investmentRoutes');
const spvRoutes = require('./routes/spvRoutes');
const investorRoutes = require('./routes/investorRoutes');
const portfolioController = require('./controllers/portfolioController');

//Setup Express App
const app = express();
// Middleware
app.use(bodyParser.json());

// Set up CORS
const allowedOrigins = ["http://localhost:5173","http://localhost:5174","https://zephrex.com"];

const corsOptions = {
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);

    if (allowedOrigins.includes(origin)) {
      callback(null, true); // Allow the request if the origin is in the allowed list
    } else {
      callback(new Error("Not allowed by CORS")); // Reject the request if the origin is not in the allowed list
    }
  },
  credentials: true, // Optional: Set to true if you need to send cookies or auth headers with the request
};

app.use(cors(corsOptions));

// Serve static files from the "uploads" directory
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

//API Routes
app.use(
  "/api",
  function hello(req, res, next) {
    console.log("Hello Api");
    return next();
  },
  route
);

// Enhanced API Routes v1
app.use('/api/v1/kyc', kycRoutes);
app.use('/api/v1/token', tokenRoutes);
app.use('/api/v1/claims', claimRoutes);
app.use('/api/v1/investments', investmentRoutes);
app.use('/api/v1/spvs', spvRoutes);
app.use('/api/v1/investors', investorRoutes);
app.use('/api/v1/portfolio', portfolioController);

// WhatsApp messaging endpoint
app.use("/api/sendWhatsappMessage", (req, res) => {
  sendWhatsappMessage(req.body);
  res.send("Message is sent");
});

// Health check endpoint
app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Mobius Securitization Platform API is healthy",
    version: "2.0.0",
    timestamp: new Date().toISOString(),
    features: [
      "ERC-3643 Token Compliance",
      "Multi-Jurisdiction Support (UAE, Singapore, Switzerland)",
      "Comprehensive KYC/AML",
      "Order Lifecycle Management",
      "SPV Management",
      "Audit Trail & Compliance Reporting"
    ]
  });
});

// Routes
app.get("/", async (req, res) => {
  res.json({
    message: "Welcome to Mobius Securitization Platform",
    description: "Enterprise-grade tokenization platform powered by ERC-3643 with comprehensive compliance for UAE, Singapore, and Switzerland jurisdictions",
    version: "2.0.0",
    endpoints: {
      kyc: "/api/v1/kyc/*",
      tokens: "/api/v1/token/*",
      claims: "/api/v1/claims/*",
      investments: "/api/v1/investments/*",
      spvs: "/api/v1/spvs/*",
      health: "/health"
    },
    regulatory_compliance: {
      jurisdictions: ["AE (UAE)", "SG (Singapore)", "CH (Switzerland)"],
      regulators: ["FSRA", "DFSA", "MAS", "FINMA", "VARA"],
      standards: ["ERC-3643", "OnchainID", "ISO 27001"]
    }
  });
});

// Get port from environment and store in Express.
const server = app.listen(port, () => {
  const protocol =
    process.env.HTTPS === "true" || process.env.NODE_ENV === "production"
      ? "https"
      : "http";
  const { address, port } = server.address();
  const host = address === "::" ? "127.0.0.1" : address;
  console.log(`🚀 Mobius Securitization Platform Server listening at ${protocol}://${host}:${port}`);
  console.log(`📊 Enhanced features: Multi-jurisdiction compliance, ERC-3643 tokens, Comprehensive audit trails`);
  console.log(`🌍 Supported jurisdictions: UAE (FSRA/DFSA), Singapore (MAS), Switzerland (FINMA)`);
});

// Connect to MongoDB
const DATABASE_URL = process.env.DB_URL || "mongodb://127.0.0.1:27017";
const DATABASE = process.env.DB || "erc3643_saas";

db(DATABASE_URL, DATABASE);
