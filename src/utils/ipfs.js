import axios from "axios";

const PINATA_API_KEY = import.meta.env.VITE_PINATA_API_KEY;
const PINATA_SECRET_KEY = import.meta.env.VITE_PINATA_SECRET_KEY;

export const uploadToIPFS = async (file) => {
  if (!file) return null;

  const url = `https://api.pinata.cloud/pinning/pinFileToIPFS`;
  
  let data = new FormData();
  data.append("file", file);

  const metadata = JSON.stringify({
    name: file.name,
    keyvalues: {
      project: "remix-of-chain-rx",
    },
  });
  data.append("pinataMetadata", metadata);

  try {
    const res = await axios.post(url, data, {
      maxBodyLength: "Infinity",
      headers: {
        "Content-Type": `multipart/form-data; boundary=${data._boundary}`,
        pinata_api_key: PINATA_API_KEY,
        pinata_secret_api_key: PINATA_SECRET_KEY,
      },
    });
    return res.data.IpfsHash;
  } catch (error) {
    console.error("Error uploading to IPFS:", error);
    throw error;
  }
};

export const getIPFSUrl = (hash) => {
  if (!hash) return "";
  return `https://gateway.pinata.cloud/ipfs/${hash}`;
};
