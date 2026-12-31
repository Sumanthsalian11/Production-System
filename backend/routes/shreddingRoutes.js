const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");

const shreddingController = require(
  "../controllers/shreddingController"
);

router.get(
  "/wo/:wo",
  authMiddleware,
  shreddingController.getWasteByWO
);

router.post(
  "/",
  authMiddleware,
  shreddingController.saveShredding
);

router.get(
  "/history",
  authMiddleware,
  shreddingController.getAllShredding
);

router.get(
  "/history/:wo",
  authMiddleware,
  shreddingController.getShreddingByWO
);

const plateShreddingController = require("../controllers/plateShreddingController");

router.get("/plates/pending", authMiddleware, plateShreddingController.getPendingPlates);
router.get("/plates/history", authMiddleware, plateShreddingController.getPlateHistory);
router.get("/plates/wo/:wo", authMiddleware, plateShreddingController.getPlatesByWO);
router.post("/plates", authMiddleware, plateShreddingController.savePlateShredding);
router.get("/plates/history/:wo", authMiddleware, plateShreddingController.getPlateHistoryByWO);

module.exports = router;
