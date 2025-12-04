const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const app = express();
const PORT = 5000;

// Middleware
app.use(cors()); // Mengizinkan React (port berbeda) mengakses server ini
app.use(express.json({ limit: '50mb' })); // Limit besar agar gambar HD bisa masuk

// Pastikan folder 'captures' ada
const CAPTURE_DIR = path.join(__dirname, 'captures');
if (!fs.existsSync(CAPTURE_DIR)) {
    fs.mkdirSync(CAPTURE_DIR);
}

// --- ROUTE: PRINT & SAVE ---
app.post('/print', (req, res) => {
    const { image } = req.body;

    if (!image) {
        return res.status(400).json({ success: false, message: 'Tidak ada data gambar.' });
    }

    // 1. Decode Base64 Image
    const base64Data = image.replace(/^data:image\/png;base64,/, "");
    
    // 2. Buat nama file unik (misal: photo_170123456.png)
    const timestamp = Date.now();
    const filename = `photo_${timestamp}.png`;
    const filePath = path.join(CAPTURE_DIR, filename);

    // 3. Simpan file ke Laptop
    fs.writeFile(filePath, base64Data, 'base64', (err) => {
        if (err) {
            console.error('Gagal menyimpan file:', err);
            return res.status(500).json({ success: false, message: 'Gagal menyimpan ke disk.' });
        }

        console.log(`[SUKSES] File tersimpan: ${filename}`);

        // 4. Perintah Print (Backend Printing)
        // Perintah ini akan menjalankan print secara background di laptop server
        
        let printCommand;
        
        // Deteksi OS (Windows vs Mac/Linux)
        if (process.platform === 'win32') {
            // Windows: Menggunakan mspaint untuk print ke Default Printer
            printCommand = `mspaint /p "${filePath}"`;
        } else {
            // Mac/Linux: Menggunakan perintah lp (Unix)
            printCommand = `lp "${filePath}"`;
        }

        exec(printCommand, (error, stdout, stderr) => {
            if (error) {
                console.error(`[ERROR PRINT]: ${error.message}`);
                // Kita return success true karena file SUDAH tersimpan, tapi print gagal
                // Anda bisa mengubah logic ini jika ingin return error ke user
                return res.json({ 
                    success: true, 
                    message: 'Foto tersimpan, tapi gagal mengirim ke printer. Cek koneksi printer.',
                    filename: filename
                });
            }
            
            console.log(`[PRINTING] Mengirim ${filename} ke printer...`);
            res.json({ 
                success: true, 
                message: 'Foto berhasil disimpan dan dicetak!',
                filename: filename
            });
        });
    });
});

app.listen(PORT, () => {
    console.log(`✅ Server Photobooth berjalan di http://localhost:${PORT}`);
    console.log(`📂 Folder penyimpanan: ${CAPTURE_DIR}`);
});