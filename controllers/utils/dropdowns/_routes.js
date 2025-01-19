const express = require("express");
const dropdowns = require("./dropdowns");
const auth = require("../../../middelwares/auth");

const router = express.Router();

router.get("/propertyForm", auth, dropdowns.propertyForm);

module.exports = router;
