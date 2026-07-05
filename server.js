require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const axios = require('axios');

// ১. সঠিক ক্লাস নাম (GoogleGenerativeAI) ইমপোর্ট করা হলো
const { GoogleGenerativeAI } = require('@google/generative-ai');

const app = express().use(bodyParser.json());

// ২. Gemini API ইনিশিয়েলাইজ করা এবং মডেল সিলেক্ট করা
const configuration = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
// টেক্সট এবং ইমেজ উভয়ের জন্য বর্তমান স্ট্যান্ডার্ড মডেল 'gemini-2.5-flash' ব্যবহার করা হলো
const model = configuration.getGenerativeModel({ model: "gemini-2.5-flash" });

const PAGE_ACCESS_TOKEN = process.env.PAGE_ACCESS_TOKEN;
const VERIFY_TOKEN = process.env.VERIFY_TOKEN;

// ১. Facebook Webhook Verification End-point
app.get('/webhook', (req, res) => {
    let mode = req.query['hub.mode'];
    let token = req.query['hub.verify_token'];
    let challenge = req.query['hub.challenge'];

    if (mode && token) {
        if (mode === 'subscribe' && token === VERIFY_TOKEN) {
            console.log('WEBHOOK_VERIFIED');
            res.status(200).send(challenge);
        } else {
            res.sendStatus(403);
        }
    }
});

// ২. Messages Receive করার End-point
app.post('/webhook', (req, res) => {
    let body = req.body;

    if (body.object === 'page') {
        // forEach এর ভেতর async/await ব্যবহারের সঠিক নিয়ম
        body.entry.forEach(async function(entry) {
            if (entry.messaging && entry.messaging[0]) {
                let webhook_event = entry.messaging[0];
                let sender_psid = webhook_event.sender.id; 

                if (webhook_event.message) {
                    await handleMessage(sender_psid, webhook_event.message);
                }
            }
        });
        res.status(200).send('EVENT_RECEIVED');
    } else {
        res.sendStatus(404);
    }
});

// ৩. Message Process ও Gemini AI দিয়ে Response তৈরি করা
async function handleMessage(sender_psid, received_message) {
    let aiResponseText = "";

    try {
        // Customer jodi Chobi (Image) pathay
        if (received_message.attachments && received_message.attachments[0].type === 'image') {
            let imageUrl = received_message.attachments[0].payload.url;
            
            // Image data fetch kora
            const imageResponse = await axios.get(imageUrl, { responseType: 'arraybuffer' });
            const imageBuffer = Buffer.from(imageResponse.data, 'binary').toString('base64');

            const imagePart = {
                inlineData: { data: imageBuffer, mimeType: "image/jpeg" },
            };

            const prompt = `You are a shop assistant. Identify this product. If it is a Black T-Shirt, say the price is 500 BDT. If it is a White Mug, say the price is 250 BDT. If it doesn't match your catalog, say "Sorry, this product is out of stock". Reply strictly in Bengali language under 2 lines.`;

            // সঠিক নিয়মে জেনারেট করা হলো
            const result = await model.generateContent([prompt, imagePart]);
            aiResponseText = result.response.text();

        } else if (received_message.text) {
            // Customer jodi normal Text lekhe
            const userText = received_message.text;
            const prompt = `Context: You are an online shop assistant. User said: "${userText}". Reply politely in conversational Bengali language within 1-2 lines.`;
            
            const result = await model.generateContent(prompt);
            aiResponseText = result.response.text();
        }

        // ফাকা মেসেজ যেন না যায় তার জন্য সেফটি চেক
        if (!aiResponseText) {
            aiResponseText = "আমি আপনার মেসেজটি বুঝতে পারিনি, দয়া করে আবার বলুন।";
        }

        // Customer er Messenger-e reply pathano
        await callSendAPI(sender_psid, { "text": aiResponseText });

    } catch (error) {
        console.error("Gemini or Processing Error:", error);
        await callSendAPI(sender_psid, { "text": "একটু সমস্যা হচ্ছে, আমি আবার চেষ্টা করছি!" });
    }
}

// ৪. Meta Graph API দিয়ে Customer-কে Message Send করার ফাংশন
async function callSendAPI(sender_psid, response) {
    let request_body = {
        "recipient": { "id": sender_psid },
        "message": response
    };

    try {
        await axios.post(`https://graph.facebook.com/v18.0/me/messages?access_token=${PAGE_ACCESS_TOKEN}`, request_body);
        console.log('Message sent successfully!');
    } catch (err) {
        console.error("Unable to send message:" + err.message);
    }
}

const PORT = process.env.PORT || 5000;
// ৫. সার্ভার স্ট্যাটাস দেখার জন্য ফ্রন্টএন্ড রুট
app.use(express.static('public')); // public ফোল্ডার এলাও করা হলো

app.get('/', (req, res) => {
    res.send(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Rosa AI Chatbot Dashboard</title>
        <script src="https://cdn.tailwindcss.com"></script>
        <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    </head>
    <body class="bg-slate-900 text-slate-100 font-sans min-height-screen flex flex-col justify-between">
        
        <!-- Navbar -->
        <nav class="bg-slate-800 border-b border-slate-700 px-6 py-4 flex justify-between items-center shadow-lg">
            <div class="flex items-center space-x-3">
                <div class="bg-indigo-600 p-2 rounded-lg text-white">
                    <i class="fa-solid fa-robot text-xl animate-pulse"></i>
                </div>
                <span class="text-xl font-bold tracking-wider text-indigo-400">Rosa AI Control Panel</span>
            </div>
            <div class="flex items-center space-x-2">
                <span class="w-3 h-3 bg-emerald-500 rounded-full animate-ping"></span>
                <span class="text-emerald-400 text-sm font-semibold">Server Live</span>
            </div>
        </nav>

        <!-- Main Content -->
        <main class="max-w-4xl mx-auto my-12 p-6 w-full">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                <!-- System Status -->
                <div class="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-xl">
                    <h3 class="text-lg font-semibold text-slate-300 mb-4 flex items-center">
                        <i class="fa-solid fa-server mr-2 text-indigo-500"></i> Webhook Credentials
                    </h3>
                    <div class="space-y-3 text-sm">
                        <div class="flex justify-between border-b border-slate-700 pb-2">
                            <span class="text-slate-400">Port:</span>
                            <span class="font-mono text-indigo-300">${PORT}</span>
                        </div>
                        <div class="flex justify-between border-b border-slate-700 pb-2">
                            <span class="text-slate-400">Verify Token:</span>
                            <span class="font-mono text-amber-400">${VERIFY_TOKEN ? '••••' + VERIFY_TOKEN.slice(-4) : 'Not Set'}</span>
                        </div>
                        <div class="flex justify-between pb-2">
                            <span class="text-slate-400">Gemini Model:</span>
                            <span class="text-emerald-400 font-semibold">gemini-2.5-flash</span>
                        </div>
                    </div>
                </div>

                <!-- Webhook URL Guide -->
                <div class="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-xl">
                    <h3 class="text-lg font-semibold text-slate-300 mb-4 flex items-center">
                        <i class="fa-solid fa-link mr-2 text-indigo-500"></i> Meta Webhook URL
                    </h3>
                    <p class="text-xs text-slate-400 mb-3">Copy this URL to your Meta Developer Portal Webhook configuration:</p>
                    <div class="bg-slate-950 p-3 rounded-lg border border-slate-800 font-mono text-xs text-indigo-400 flex justify-between items-center select-all">
                        <span>https://your-domain.com/webhook</span>
                    </div>
                </div>
            </div>

            <!-- Webhook Connection Status / Activity Log Placeholder -->
            <div class="bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-xl">
                <h3 class="text-lg font-semibold text-slate-300 mb-3 flex items-center">
                    <i class="fa-solid fa-terminal mr-2 text-indigo-500"></i> Setup Quick Checklist
                </h3>
                <ul class="space-y-2.5 text-sm text-slate-300">
                    <li class="flex items-center"><i class="fa-regular fa-circle-check text-emerald-500 mr-2.5"></i> Node.js Server Environment Active</li>
                    <li class="flex items-center"><i class="fa-regular fa-circle-check text-emerald-500 mr-2.5"></i> Gemini AI API Authentication Configured</li>
                    <li class="flex items-center"><i class="fa-solid fa-arrow-right text-amber-500 mr-2.5"></i> Expose your server using <b>ngrok</b> (e.g. <code class="bg-slate-900 px-1 py-0.5 rounded text-amber-300">ngrok http 5000</code>)</li>
                    <li class="flex items-center"><i class="fa-solid fa-arrow-right text-amber-500 mr-2.5"></i> Link the ngrok HTTPS link with Facebook Developer Dashboard</li>
                </ul>
            </div>
        </main>

        <!-- Footer -->
        <footer class="bg-slate-950 text-center py-4 text-xs text-slate-500 border-t border-slate-800">
            &copy; 2026 Rosa Bot Panel &bull; Powered by Gemini AI
        </footer>

    </body>
    </html>
    `);
});
app.listen(PORT, () => console.log(`Server is running on port ${PORT}`));