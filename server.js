const express = require('express');
const cors = require('cors');
const FormData = require('form-data');
const fetch = require('node-fetch');
const path = require('path');
const multer = require('multer');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || (process.argv[2] ? parseInt(process.argv[2]) : 3000);
// OCR 接口地址（文档：https://uapis.cn/docs/api-reference/post-image-ocr）
const OCR_API_URL = 'https://uapis.cn/api/v1/image/ocr';

// 获取静态文件目录，兼容pkg打包
function getStaticPath() {
  const isPackaged = process.pkg !== undefined;
  if (isPackaged) {
    // pkg打包时，使用临时目录解压静态文件
    const tempDir = path.join(require('os').tmpdir(), 'ssq-assistant');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }
    // 每次都重新写入index.html，确保是最新的
    const indexHtmlPath = path.join(tempDir, 'index.html');
    const indexHtml = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
    fs.writeFileSync(indexHtmlPath, indexHtml);
    return tempDir;
  } else {
    return __dirname;
  }
}

const staticPath = getStaticPath();

// 中间件
app.use(cors());
app.use(express.static(staticPath));
app.use(express.json());
const upload = multer({ storage: multer.memoryStorage() });

// 代理双色球历史数据
app.get('/api/ssq-data', async (req, res) => {
  try {
    console.log('[后端] 收到获取双色球历史数据请求');
    const response = await fetch('https://gh-proxy.org/https://raw.githubusercontent.com/wanghao137/ssq-data-lab/refs/heads/main/data/draws.json');
    
    if (!response.ok) {
      console.error('[后端] 上游接口返回错误:', response.status);
      return res.status(response.status).json({ error: `上游接口请求失败: ${response.status}` });
    }
    
    const data = await response.json();
    console.log('[后端] 双色球历史数据:', data);
    res.json(data);
  } catch (error) {
    console.error('[后端] 获取双色球数据失败:', error);
    res.status(500).json({ error: error.message || '获取数据失败' });
  }
});

// 代理OCR接口
app.post('/api/ocr', upload.single('file'), async (req, res) => {
  try {
    console.log('[后端] 收到OCR识别请求，文件名:', req.file?.originalname);
    if (!req.file) {
      return res.status(400).json({ error: '请上传图片文件' });
    }

    const form = new FormData();
    const fileOptions = { filename: req.file.originalname || 'image.jpg' };
    // 仅在拿到真实图片类型时显式指定，避免 application/octet-stream 导致上游拒收
    if (req.file.mimetype && req.file.mimetype.startsWith('image/')) {
      fileOptions.contentType = req.file.mimetype;
    }
    form.append('file', req.file.buffer, fileOptions);
    form.append('need_location', 'false');

    const response = await fetch(OCR_API_URL, {
      method: 'POST',
      body: form,
      headers: form.getHeaders()
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      // 文档错误格式：{ code, message }，优先透传上游错误信息
      const message = result.message || result.error || `OCR接口请求失败: ${response.status}`;
      console.error('[后端] OCR接口返回错误:', response.status, message);
      return res.status(response.status).json({ error: message });
    }

    console.log('[后端] OCR识别结果:', result);
    res.json(result);
  } catch (error) {
    console.error('[后端] OCR识别失败:', error);
    res.status(500).json({ error: error.message || 'OCR识别失败' });
  }
});

// 启动服务器
app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║                                                            ║
║   🎱 双色球预测和验奖助手                                   ║
║                                                            ║
║   服务器运行在: http://localhost:${PORT}                       ║
║                                                            ║
╚════════════════════════════════════════════════════════════╝
  `);
});
