const express = require('express');
const cors = require('cors');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

const commonAnswersCache = {
    '感冒': { answer: '普通感冒常见症状包括：打喷嚏、鼻塞、流涕、喉咙痛、咳嗽等，通常不伴随高烧。建议多休息、多喝水。', diet: { advice: ['多喝温开水/淡盐水', '鸡汤等营养汤类', '富含维C的水果（橙子、猕猴桃）', '易消化的粥类'], avoid: ['冷饮/冰品', '油炸食品', '辛辣刺激性食物', '乳制品'] }},
    '失眠': { answer: '缓解失眠方法：1.保持规律作息 2.睡前避免咖啡因 3.营造安静环境 4.适当运动 5.可尝试冥想放松', diet: { advice: ['温牛奶', '小米粥', '香蕉', '核桃仁'], avoid: ['咖啡/茶', '酒精饮料', '辛辣食物', '高糖零食'] }},
};

app.post('/api/ask', async (req, res) => {
    const userQuestion = req.body.question?.trim();
    
    if (!userQuestion) {
        return res.status(400).json({ error: '问题内容不能为空' });
    }

    for (const [keyword, data] of Object.entries(commonAnswersCache)) {
        if (userQuestion.includes(keyword)) {
            return res.json(data);
        }
    }

    try {
        const aiResponse = await askDeepSeekAI(userQuestion);
        res.json(aiResponse);
    } catch (error) {
        console.error('调用AI API失败:', error);
        res.status(500).json({ 
            answer: '抱歉，AI服务暂时不可用。您可以尝试刷新或稍后再问。',
            diet: null 
        });
    }
});

async function askDeepSeekAI(question) {
    const apiKey = process.env.DEEPSEEK_API_KEY;
    const apiUrl = 'https://api.deepseek.com/chat/completions';

    const systemPrompt = `你是一个专业、谨慎的医疗健康助手。请用中文回答用户的健康咨询。
请将回答组织成以下两个部分：
1.  **常规建议**：提供清晰、简洁、安全的行动建议或知识说明。强调必要时需咨询医生。
2.  **饮食建议**：以JSON格式提供，包含两个数组："advice"（建议食用的食物或类别）和"avoid"（建议避免的食物或类别）。每个数组包含4-6条具体建议。

**输出格式要求**：
首先输出常规建议（纯文本）。
然后，在新的一行，输出一个格式严格的JSON对象，只包含"diet"键，其值是包含"advice"和"avoid"数组的对象。
示例：
【常规建议文本】
{"diet": {"advice": ["食物A", "食物B"], "avoid": ["食物C", "食物D"]}}

**重要规则**：
- 绝不提供明确的诊断、治疗方案或药物推荐。
- 所有建议都应是普适性、安全性高的健康指导。
- 如果问题涉及严重疾病、急症或你无法判断，请直接说明“此问题涉及专业医疗诊断，请立即咨询医生或前往医院就诊”，并返回空的饮食建议。
- 饮食建议要具体、可操作，避免“健康饮食”等模糊表述。`;

    const requestBody = {
        model: "deepseek-chat",
        messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: question }
        ],
        temperature: 0.7,
        max_tokens: 1000
    };

    const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
        throw new Error(`API请求失败: ${response.status}`);
    }

    const data = await response.json();
    const aiRawText = data.choices[0]?.message?.content || '';

    const jsonMatch = aiRawText.match(/\{[\s\S]*\}/);
    let answerText = aiRawText;
    let dietData = null;

    if (jsonMatch) {
        try {
            dietData = JSON.parse(jsonMatch[0]);
            answerText = aiRawText.substring(0, jsonMatch.index).trim();
        } catch (e) {
            console.error('解析AI返回的JSON失败:', e);
            answerText = aiRawText;
        }
    }

    return {
        answer: answerText || '未收到有效回复。',
        diet: dietData?.diet || null
    };
}

app.listen(port, () => {
    console.log(`后端API服务器运行在 http://localhost:${port}`);
});