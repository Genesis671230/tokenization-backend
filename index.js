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
const serviceRoutes = require('./routes/serviceRoutes');
const drivingLicenseRoutes = require('./routes/drivingLicenseRoutes');
const tokenRoutes = require('./routes/tokenRoutes');
const claimRoutes = require('./routes/claimRoutes');
const investmentRoutes = require('./routes/investmentRoutes');
//Setup Express App
const app = express();
// Middleware
app.use(bodyParser.json());
// Set up CORS
//allow any origin
// const options = [
//   "http://localhost:3000",
//   "https://reignestatescrm.site"
// ];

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

//API Routes
// app.use("/public", express.static("uploads"));
// Serve static files from the "uploads" directory
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
app.use(
  "/api",
  function hello(req, res, next) {
    console.log("Hello Api");
    return next();
  },
  route
);
app.use('/api/v1/kyc', kycRoutes);
app.use('/api/v1/token', tokenRoutes);
app.use('/api/v1/claims', claimRoutes);
app.use('/api/v1/investments', investmentRoutes);


app.use("/api/sendWhatsappMessage", (req, res) => {
  sendWhatsappMessage(req.body);
  res.send("Message is sent");
});

// Routes
app.use('/api/services', serviceRoutes);
app.use('/api/driving-license', drivingLicenseRoutes);
app.get("/", async (req, res) => {
  res.send("Welcome to my world...");

  //! for Delete folder ./uploads
  // const folderPath = './uploads'; // Use the appropriate path here
  // try {
  //     function remov eFolderRecursive(folderPath) {
  //         if (fs.existsSync(folderPath)) {
  //             fs.readdirSync(folderPath).forEach(file => {
  //                 const curPath = path.join(folderPath, file);

  //                 if (fs.lstatSync(curPath).isDirectory()) {
  //                     removeFolderRecursive(curPath); // Recursive call for subdirectories
  //                 } else {
  //                     fs.unlinkSync(curPath); // Delete file
  //                 }
  //             });

  //             fs.rmdirSync(folderPath); // Remove empty directory
  //             console.log(`Folder ${folderPath} and its contents have been removed.`);
  //         }
  //     }
  //     removeFolderRecursive(folderPath);
  //     res.send({ message: `Folder ${folderPath} and its contents have been removed.` });
  // } catch (err) {
  //     console.error(`Error removing folder: ${err.message}`);
  //     res.status(500).send({ message: `Error removing folder: ${err.message}` });
  // }
});

// Get port from environment and store in Express.

const server = app.listen(port, () => {
  const protocol =
    process.env.HTTPS === "true" || process.env.NODE_ENV === "production"
      ? "https"
      : "http";
  const { address, port } = server.address();
  const host = address === "::" ? "127.0.0.1" : address;
  console.log(`Server listening at ${protocol}://${host}:${port}`);
});

// Connect to MongoDB

const DATABASE_URL = process.env.DB_URL || "mongodb://127.0.0.1:27017";
// const DATABASE_URL = 'mongodb://127.0.0.1:27017'
const DATABASE = process.env.DB || "erc3643_saas";

db(DATABASE_URL, DATABASE);
