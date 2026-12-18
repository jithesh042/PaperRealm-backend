
import mongoose from "mongoose";

const chapterSchema = new mongoose.Schema({
  chapterNumber: Number,
  chapterTitle: String,

  // Cloudinary URLs
  pdfFile: String,
  image: String,

  // Cloudinary public IDs
  pdfPublicId: String,
  imagePublicId: String,
});

const uploadSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    type: {
      type: String,
      required: true,
      enum: ["manga", "manhwa", "novel"],
    },

    title: {
      type: String,
      required: true,
    },

    // Cover image URL and public ID
    image: String,
    imagePublicId: String,

    genres: [String],
    author: String,
    description: String,

    ratings: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          required: true,
        },
        rate: {
          type: Number,
          min: 1,
          max: 5,
        },
      },
    ],

    chapters: [chapterSchema],
  },
  {
    timestamps: true,
  }
);

export default mongoose.model("Upload", uploadSchema);
