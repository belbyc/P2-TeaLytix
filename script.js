
        let currentFilter = 'total'; // 'total' or a year like '2024'
        let currentGraph = 'timeSeries'; // 'timeSeries' or 'distribution'
        let conversationData = null;
        let parsedData = null; // cached parsed data
        let currentStep = 1; // 1-7 for onboarding steps

        // Step descriptions for the onboarding carousel
        const steps = [
            {
                number: 1,
                name: "Navigate to Settings",
                description: "Navigate to \"Settings\" by clicking on the account profile located at the bottom left of the page."
            },
            {
                number: 2,
                name: "Find the Button to Export Data",
                description: "Go to \"Data controls\" page, and click \"Export\" to export data."
            },
            {
                number: 3,
                name: "Confirm Export",
                description: "Click on \"Confirm export\" from the pop-up window."
            },
            {
                number: 4,
                name: "Receive Verification Code",
                description: "Go to the email inbox that's linked to your ChatGPT account to find the verification code."
            },
            {
                number: 5,
                name: "Enter Verification Code",
                description: "Enter the code to confirm your email for the data export."
            },
            {
                number: 6,
                name: "Wait to Receive Data Export Email",
                description: "Click \"Download data export\" to receive all files."
            },
            {
                number: 7,
                name: "Locate File Named conversations.json",
                description: "Find file \"conversations.json\" in the ZIP file downloaded from the email. Upload this file to get analytics."
            }
        ];

        // Initialize carousel dots
        function initializeCarousel() {
            const dotsContainer = document.getElementById('dotsContainer');
            dotsContainer.innerHTML = '';
            for (let i = 1; i <= 7; i++) {
                const dot = document.createElement('div');
                dot.className = 'dot' + (i === currentStep ? ' active' : '');
                dot.addEventListener('click', () => goToStep(i));
                dotsContainer.appendChild(dot);
            }
        }

        // Update carousel to show current step
        function updateCarousel() {
            const image = document.getElementById('carouselImage');
            image.src = `img/${currentStep}.png`;
            image.alt = `Step ${currentStep}`;

            const stepData = steps[currentStep - 1];
            document.getElementById('stepCounter').textContent = `${currentStep}/7`;
            document.getElementById('stepName').textContent = stepData.name;
            document.getElementById('stepDescription').textContent = stepData.description;

            // Update button states
            document.getElementById('prevBtn').disabled = currentStep === 1;
            document.getElementById('nextBtn').disabled = currentStep === 7;

            // Update dots
            const dots = document.querySelectorAll('.dot');
            dots.forEach((dot, index) => {
                if (index === currentStep - 1) {
                    dot.classList.add('active');
                } else {
                    dot.classList.remove('active');
                }
            });
        }

        function goToStep(step) {
            currentStep = Math.max(1, Math.min(7, step));
            updateCarousel();
        }

        function previousStep() {
            goToStep(currentStep - 1);
        }

        function nextStep() {
            goToStep(currentStep + 1);
        }

        document.getElementById('jsonFile').addEventListener('change', loadFile);
        document.getElementById('graphSelector').addEventListener('change', handleGraphChange);
        document.getElementById('prevBtn').addEventListener('click', previousStep);
        document.getElementById('nextBtn').addEventListener('click', nextStep);
        window.addEventListener('resize', syncRadarHeight);

        // Initialize carousel on page load
        initializeCarousel();
        updateCarousel();

        function loadFile(e) {
            const file = e.target.files[0];
            if (!file) return;

            document.getElementById('fileName').textContent = `File loaded: ${file.name}`;
            document.getElementById('onboardingSection').classList.add('hidden');
            document.getElementById('loading').style.display = 'block';
            document.getElementById('content').style.display = 'none';
            document.getElementById('error').textContent = '';

            const reader = new FileReader();
            reader.onload = function(event) {
                try {
                    conversationData = JSON.parse(event.target.result);
                    parsedData = parseAllData();
                    buildFilterButtons();
                    document.getElementById('loading').style.display = 'none';
                    document.getElementById('content').style.display = 'block';
                    currentFilter = 'total';
                    currentGraph = 'timeSeries';
                    document.getElementById('graphSelector').value = 'timeSeries';
                    updateGraphVisibility();
                    updateDashboard();
                } catch (err) {
                    showError('Failed to parse JSON: ' + err.message);
                }
            };
            reader.readAsText(file);
        }

        function handleGraphChange(e) {
            currentGraph = e.target.value;
            updateGraphVisibility();
        }

        function updateGraphVisibility() {
            const isTimeSeries = currentGraph === 'timeSeries';
            document.getElementById('timeSeriesPanel').classList.toggle('active', isTimeSeries);
            document.getElementById('distributionPanel').classList.toggle('active', !isTimeSeries);
        }

        function syncRadarHeight() {
            const radarVisual = document.querySelector('.radar-visual');
            const legendEl = document.getElementById('radarLegend');
            if (!radarVisual || !legendEl) return;

            if (window.innerWidth <= 900) {
                radarVisual.style.height = '320px';
            } else {
                const targetHeight = Math.max(legendEl.offsetHeight, 320);
                radarVisual.style.height = `${targetHeight}px`;
            }

            if (window.radarChartInstance) {
                window.radarChartInstance.resize();
            }
        }

        // Parse all data once and cache it
        function parseAllData() {
            const conversations = Array.isArray(conversationData) ? conversationData : [conversationData];

            const allMessages = [];       // {date, year, month, convIndex}
            const allTokenCapHits = [];   // {date, year, convIndex}
            const allModelUsage = [];     // {year, convIndex, model}
            const convYears = {};          // year -> Set of conversation indices

            conversations.forEach((conv, ci) => {
                if (!conv.mapping) return;
                const convCreateYear = conv.create_time ? new Date(conv.create_time * 1000).getFullYear() : null;

                Object.values(conv.mapping).forEach(node => {
                    const msg = node.message;
                    if (msg && msg.create_time) {
                        const date = new Date(msg.create_time * 1000);
                        const year = date.getFullYear();
                        const dateStr = date.toISOString().split('T')[0];
                        const monthStr = dateStr.substring(0, 7);
                        allMessages.push({ date, dateStr, year, monthStr, convIndex: ci });
                    }

                    const finishType = msg && msg.metadata && msg.metadata.finish_details
                        ? msg.metadata.finish_details.type
                        : null;
                    if (finishType === 'max_tokens') {
                        const ts = (msg && msg.create_time) || conv.create_time;
                        if (ts) {
                            const date = new Date(ts * 1000);
                            const year = date.getFullYear();
                            allTokenCapHits.push({ date, year, convIndex: ci });
                        }
                    }

                    const role = msg && msg.author ? msg.author.role : null;
                    const modelSlug = msg && msg.metadata ? msg.metadata.model_slug : null;
                    if (role === 'assistant' && modelSlug) {
                        const ts = (msg && msg.create_time) || conv.create_time;
                        if (ts) {
                            const date = new Date(ts * 1000);
                            const year = date.getFullYear();
                            allModelUsage.push({ year, convIndex: ci, model: modelSlug });
                        }
                    }
                });

                // Track which years each conversation belongs to
                if (convCreateYear) {
                    if (!convYears[convCreateYear]) convYears[convCreateYear] = new Set();
                    convYears[convCreateYear].add(ci);
                }
            });

            // Also assign conversations to years based on their messages
            allMessages.forEach(msg => {
                if (!convYears[msg.year]) convYears[msg.year] = new Set();
                convYears[msg.year].add(msg.convIndex);
            });

            const years = [...new Set(allMessages.map(m => m.year))].sort();

            // Categorize conversations
            const catKeywords = {
                'Coding & Development': [
                    'code', 'javascript', 'js ', 'html', 'css', 'api', 'github', 'vs code',
                    'mongodb', 'node', 'p5.js', 'debug', 'deploy', 'server', 'fetch',
                    'variable', 'function', 'array', 'json', 'localstorage', 'setitem',
                    'referenceerror', 'svg', 'nav bar', 'flexbox', 'grid', 'query',
                    'commit', 'push', 'repo', 'link vs code', 'live search', 'popup',
                    'button', 'overflow', 'expiry', 'localhost', 'web app', 'cocktail',
                    'arduino', 'speech recognition', 'generate', 'script', 'download node',
                    'close button', 'search page', 'random answer', 'data display',
                    'meta tags', 'commenting in phoenix', 'saving and downloading',
                    'live server', 'vertical text alignment', 'local storage',
                    'voice recognition', 'phrase recognition', 'next big app',
                    'particles gpu', 'kinect'
                ],
                'Design & Creative Tools': [
                    'figma', 'illustrator', 'cinema 4d', 'c4d', 'indesign', 'adobe',
                    '3d model', 'ux', 'ui', 'design', 'spline', 'gltf', 'fbx',
                    'laser cut', 'animation', 'aero', 'spark ar', 'keynote',
                    'rgb', 'cmyk', 'font', 'graphic', 'portfolio', 'booklet',
                    'meshmixer', 'extrusion', 'bodoni', 'creative portrait',
                    'touchdesigner', 'interaction design', 'page flip',
                    'cartoon snowboarder', 'captions', 'jpg link',
                    'cleaning overlap', 'extend angled'
                ],
                'Writing & Communication': [
                    'email', 'message', 'polite', 'polished', 'rewrite', 'revision',
                    'wording', 'draft', 'reply', 'response', 'tone', 'discord intro',
                    'thank you', 'professional', 'shorten', 'enhance', 'improve writing',
                    'check grammar', 'sentence', 'bio option', 'crying', 'encourage',
                    'clarify', 'refine', 'rewording', 'confirm', 'request for',
                    'hey belinda', 'appreciation', 'complaints about'
                ],
                'Academic & School': [
                    'cite', 'citation', 'apa', 'mla', 'assignment', 'class',
                    'grade', 'professor', 'reflection', 'project', 'submission',
                    'persona', 'case study', 'research', 'reflexivity', 'narrative',
                    'interview question', 'enrollment', 'co-creation', 'competitive analysis',
                    'taxonomy', 'diversity', 'leadership', 'trait theory', 'evaluation',
                    'diagram', 'affordance', 'page number', 'one-page', 'process understanding',
                    'medusa', 'perseus', 'poseidon', 'athena', 'ovid', 'metamorphoses',
                    'gmo', 'mental health act', 'photojournalist', 'ratio',
                    'full-stack developer'
                ],
                'Hackathon & Events': [
                    'hackathon', 'hackville', 'sponsor', 'mlh', 'workshop', 'event',
                    'karaoke', 'run of show', 'onboarding', 'catering', 'merchandise',
                    'rsvp', 'ellehacks', 'ixda', 'judge', 'mentor', 'team leader',
                    'shift', 'mic setup', 'pamphlet', 'concert'
                ],
                'Language & Translation': [
                    'translate', 'translation', 'meaning', 'english', 'chinese',
                    'mandarin', 'pronunciation', 'indonesian',
                    '\u7ffb\u8bd1', '\u610f\u601d', '\u8bf4\u6cd5',
                    'me vs i', 'words with', 'letter words', 'synonym',
                    '\u5acc\u5f03', '\u6cb9\u817b', '\u641e\u5c41\u68cd\u5b50',
                    '\u7f8a\u81bb\u5473', '\u7167\u846b\u82a6\u753b\u74e2',
                    '\u62c9\u8fd1', '\u7814\u7a76\u751f', '\u5408\u4f5c\u9080\u7ea6',
                    'industry vs industrial'
                ],
                'Personal & Daily Life': [
                    'pizza', 'shipping', 'bluetooth', 'wood glue', 'eyelash',
                    'dreamy', 'cache', 'earbuds', 'macbook', 'macos',
                    'sleepiness', 'icloud', 'iphone', 'canon', 'conditioner',
                    'gift giving', 'thumb grip', 'purchase interest',
                    'cooking', 'bake', 'salmon', 'dumpling', 'tapioca',
                    'breakfast', 'northern lights', 'drought', 'shrub',
                    'connect mac', 'connect mx', 'erasing', 'hard drive',
                    'moving cities', 'homebuyer', 'parasympathetic',
                    '\u5e8a\u4e0a\u87a8\u866b', 'storage option',
                    'display windows', 'photo zip', 'clean mac',
                    'keyboard as controller', 'progress bar',
                    'sleep', 'lavender', 'boiling'
                ]
            };

            const convCategories = [];
            conversations.forEach((conv, ci) => {
                const title = (conv.title || '').toLowerCase();
                let assigned = 'Other';
                for (const [cat, keywords] of Object.entries(catKeywords)) {
                    for (const kw of keywords) {
                        if (title.includes(kw.toLowerCase())) {
                            assigned = cat;
                            break;
                        }
                    }
                    if (assigned !== 'Other') break;
                }
                convCategories[ci] = assigned;
            });

            return {
                conversations,
                allMessages,
                allTokenCapHits,
                allModelUsage,
                convYears,
                years,
                convCategories,
                convWordSets: buildWordData(conversations)
            };
        }

        function buildWordData(conversations) {
            const stopWords = new Set([
                // Function words: articles, pronouns, prepositions, conjunctions, auxiliaries, determiners
                'the','a','an','and','or','but','in','on','at','to','for','of','with','by',
                'from','is','it','its','that','this','was','are','be','been','being','have',
                'has','had','do','does','did','will','would','could','should','may','might',
                'shall','can','not','no','so','if','as','we','they','he','she','you','i',
                'me','my','your','our','their','his','her','them','us','what','which','who',
                'whom','when','where','why','how','all','each','every','both','few','more',
                'most','other','some','such','than','too','very','just','about','above',
                'after','again','also','am','any','because','before','between','here',
                'there','these','those','then','now','only','own','same','into','over',
                'under','up','out','off','down','per','let','whether','upon','without',
                'while','through','since','one','two','three','four','five','six','seven',
                'eight','nine','ten','etc','below','along','during','toward','towards',
                'within','across','against','among','onto','till','until','though','although',
                'either','neither','nor','yet','thus','hence','therefore','whereas','whereby',
                // Contraction artifacts
                'don','doesn','won','isn','wasn','aren','couldn','wouldn','shouldn',
                'hasn','haven','hadn','didn','weren','mustn','ain','needn','shan','ve','ll','re',
                // Generic / light verbs (including 3rd-person & past forms)
                'get','got','going','go','like','want','need','know','think','see','use',
                'make','say','said','take','look','give','made','try','trying','come',
                'put','set','keep','run','let','tell','ask','asked','asking','write',
                'read','show','move','hold','turn','call','called','follow','leave',
                'bring','send','pick','pull','stay','stand','sit','play','pay','cut',
                'happen','seem','seems','feel','wanted','done','doing','add',
                'added','adding','allow','helps','keeps','needs','makes','making',
                'works','looks','takes','gives','goes','comes','gets','puts','brings',
                'offers','serves','provides','suggests','mentions','refers','applies',
                'covers','builds','creates','defines','describes','presents','combines',
                'connects','displays','ensures','adjusts','includes','including',
                'recommend','suggest','apply','mention','refer','cover','build',
                'create','provide','include','ensure','adjust','display','define',
                'describe','present','combine','connect','offer','serve',
                'update','remove','replace','handle','manage','maintain','represent',
                'indicate','require','involve','determine','contain','appear','remain',
                'exist','relate','enable','specify','match','fit','meet','avoid',
                'consider','compare','expect','assume','prefer','depend','vary',
                // Generic adjectives & adverbs
                'good','great','really','well','right','sure','new','first','long',
                'big','small','little','much','many','different','best','better',
                'able','certain','clear','common','full','general','high','large',
                'last','least','left','less','likely','main','overall','particular',
                'possible','several','similar','simple','simply','slightly','specific',
                'real','free','quick','multiple','single','whole','entire','basic',
                'clean','smooth','modern','strong','polished','professional','direct',
                'friendly','short','correct','enough','actually','already','always',
                'even','still','quite','rather','often','usually','especially',
                'directly','together','instead','around','away','back',
                'perfect','nice','fine','easy','hard','important','available',
                'relevant','appropriate','consistent','additional','necessary','separate',
                'original','standard','typical','proper','current','previous','final',
                'initial','primary','minor','major','optional','default','visual',
                'various','complete','ready',
                // Generic nouns (too vague to be topical)
                'thing','things','something','anything','way','part','point','bit',
                'lot','kind','sort','case','example','place','side','end','hand',
                'world','people','day','days','time','times','year','years',
                'number','level','line','list','order','step','steps','state',
                'result','sense','matter','terms','note','word','words','name','names',
                'details','changes','information','process','structure','version',
                'option','options','context','interest','mind','idea','approach',
                'section','feature','element','effect','format','tool','content',
                'text','data','key','type','work','second',
                'value','values','input','output','size','position','area',
                'issue','issues','reason','role','source','base','form','group',
                'item','items','label','reference','set','sets','title','user',
                // Discourse markers & filler
                'yes','ok','okay','thanks','thank','please','however','also',
                'next','another','once','following','found',
                'given','based','using','used','related','needed','depending',
                'working','support','focus','understand','answer',
                'help','start','change','check','find','open','close',
                'sound','sounds','tone','top','access',
                'want','below','above','here','note','just','basically','essentially',
                'generally','typically','specifically','effectively','particularly',
                'obviously','clearly','simply','exactly','completely','absolutely',
                'definitely','certainly','probably','possibly','perhaps','maybe',
                'apparently','relatively','significantly','slightly','roughly',
                // Additional generic/functional words
                'mean','means','further','keeping','looking','creating','making',
                'using','having','getting','going','coming','saying','seeing',
                'taking','putting','running','setting','trying','asking','telling',
                'writing','reading','showing','moving','turning','calling','leaving',
                'bringing','sending','picking','pulling','staying','standing','sitting',
                'playing','paying','cutting','choosing','choose','casual','mention',
                'mentioned','third','itself','yourself','themselves','ourselves',
                'herself','himself','myself','anything','everything','nothing',
                'someone','everyone','nobody','whoever','whatever','wherever',
                'whenever','however','whichever','furthermore','moreover','likewise',
                'nonetheless','nevertheless','regardless','accordingly','consequently',
                'meanwhile','otherwise','regardless','subsequently','henceforth',
                'rather','whether','neither','either'
            ]);

            // convIndex -> Set of words found in that conversation
            const convWords = [];
            // word -> { count, convSet }
            const wordStats = Object.create(null);

            conversations.forEach((conv, ci) => {
                if (!conv.mapping) { convWords[ci] = new Set(); return; }
                const thisConvWords = new Set();

                Object.values(conv.mapping).forEach(node => {
                    const msg = node.message;
                    if (!msg || !msg.content) return;
                    const role = msg.author && msg.author.role;
                    if (role !== 'user' && role !== 'assistant') return;
                    const parts = msg.content.parts || [];
                    parts.forEach(part => {
                        if (typeof part !== 'string') return;
                        // Match only pure alphabetic words (no apostrophes → no contractions)
                        const tokens = part.toLowerCase().match(/\b[a-z]{3,}\b/g) || [];
                        tokens.forEach(w => {
                            if (!stopWords.has(w)) {
                                if (!wordStats[w]) wordStats[w] = { count: 0, convSet: new Set() };
                                wordStats[w].count++;
                                wordStats[w].convSet.add(ci);
                                thisConvWords.add(w);
                            }
                        });
                    });
                });

                convWords[ci] = thisConvWords;
            });

            return { convWords, wordStats };
        }

        function buildFilterButtons() {
            const controlsEl = document.getElementById('controls');
            controlsEl.innerHTML = '';

            // Total button
            const totalBtn = document.createElement('button');
            totalBtn.className = 'timeframe-btn active';
            totalBtn.dataset.filter = 'total';
            totalBtn.textContent = 'Total';
            totalBtn.addEventListener('click', handleFilterClick);
            controlsEl.appendChild(totalBtn);

            // Year buttons
            parsedData.years.forEach(year => {
                const btn = document.createElement('button');
                btn.className = 'timeframe-btn';
                btn.dataset.filter = String(year);
                btn.textContent = String(year);
                btn.addEventListener('click', handleFilterClick);
                controlsEl.appendChild(btn);
            });
        }

        function handleFilterClick() {
            document.querySelectorAll('.timeframe-btn').forEach(b => b.classList.remove('active'));
            this.classList.add('active');
            currentFilter = this.dataset.filter;
            updateDashboard();
        }

        function updateDashboard() {
            const stats = calculateStats();
            updateStats(stats);
            updateLongestConversation();
            updateCharts(stats);
        }

        function calculateStats() {
            let messages;
            if (currentFilter === 'total') {
                messages = parsedData.allMessages;
            } else {
                const year = parseInt(currentFilter);
                messages = parsedData.allMessages.filter(m => m.year === year);
            }

            const totalMessages = messages.length;

            // Count conversations
            let totalConversations;
            if (currentFilter === 'total') {
                totalConversations = parsedData.conversations.length;
            } else {
                const year = parseInt(currentFilter);
                totalConversations = parsedData.convYears[year] ? parsedData.convYears[year].size : 0;
            }

            // Messages by date
            const messagesByDate = {};
            const messagesByMonth = {};
            messages.forEach(m => {
                messagesByDate[m.dateStr] = (messagesByDate[m.dateStr] || 0) + 1;
                messagesByMonth[m.monthStr] = (messagesByMonth[m.monthStr] || 0) + 1;
            });

            const sortedDates = Object.keys(messagesByDate).sort();

            // Calculate day span for average
            let daySpan = 0;
            if (sortedDates.length > 0) {
                const first = new Date(sortedDates[0]);
                const last = new Date(sortedDates[sortedDates.length - 1]);
                daySpan = (last - first) / (1000 * 60 * 60 * 24) + 1; // inclusive
            }

            const avgMessagesDaily = daySpan > 0 ? (totalMessages / daySpan).toFixed(1) : '0';
            const avgMessagesPerConversation = totalConversations > 0
                ? (totalMessages / totalConversations).toFixed(1)
                : '0';

            return {
                totalConversations,
                totalMessages,
                avgMessagesDaily,
                avgMessagesPerConversation,
                activeDays: Object.keys(messagesByDate).length,
                daySpan,
                messagesByDate,
                messagesByMonth,
                sortedDates
            };
        }

        function updateStats(stats) {
            document.getElementById('totalConversations').textContent = stats.totalConversations.toLocaleString();
            document.getElementById('totalMessages').textContent = stats.totalMessages.toLocaleString();
            document.getElementById('avgMessages').textContent = stats.avgMessagesDaily;

            if (currentFilter === 'total') {
                document.getElementById('avgLabel').textContent = 'Per Day (Overall)';
            } else {
                document.getElementById('avgLabel').textContent = `Per Day (${currentFilter})`;
            }

            document.getElementById('conversationsHelper').textContent = currentFilter === 'total'
                ? 'All conversation threads in the dataset.'
                : `Conversation threads active during ${currentFilter}.`;

            document.getElementById('messagesHelper').textContent = currentFilter === 'total'
                ? 'Total user + assistant messages across all years.'
                : `Total user + assistant messages during ${currentFilter}.`;

            document.getElementById('avgHelper').textContent = `Computed over ${stats.daySpan} days (${stats.activeDays} active days).`;

            updateChartSubtitles();
        }

        function updateChartSubtitles() {
            const scopeText = currentFilter === 'total' ? 'the overall dataset' : currentFilter;
            document.getElementById('categorySub').textContent = `Conversation themes by share of conversations in ${scopeText}.`;
            document.getElementById('wordSub').textContent = `Words that appear across the most conversations in ${scopeText}.`;
            document.getElementById('radarSub').textContent = `Normalized 0–10 profile for ${scopeText}. Hover points to see raw values.`;
            document.getElementById('timeSeriesSub').textContent = currentFilter === 'total'
                ? 'Trend line by month for the full dataset.'
                : `Trend line by day for ${currentFilter}.`;
            document.getElementById('distributionSub').textContent = currentFilter === 'total'
                ? 'Message totals grouped by year.'
                : `Message totals grouped by month in ${currentFilter}.`;
        }

        function updateLongestConversation() {
            // Get conversations in scope
            let convIndices;
            if (currentFilter === 'total') {
                convIndices = parsedData.conversations.map((_, i) => i);
            } else {
                const year = parseInt(currentFilter);
                convIndices = parsedData.convYears[year] ? [...parsedData.convYears[year]] : [];
            }

            // Find conversation with most messages
            let longestConvIndex = -1;
            let maxMessages = 0;

            convIndices.forEach(ci => {
                const conv = parsedData.conversations[ci];
                if (!conv.mapping) return;
                const messageCount = Object.keys(conv.mapping).length;
                if (messageCount > maxMessages) {
                    maxMessages = messageCount;
                    longestConvIndex = ci;
                }
            });

            // Display the longest conversation info
            if (longestConvIndex === -1) {
                document.getElementById('longestTitle').textContent = '—';
                document.getElementById('longestMessages').textContent = '—';
                document.getElementById('longestDate').textContent = '—';
                document.getElementById('longestTime').textContent = '—';
                return;
            }

            const conv = parsedData.conversations[longestConvIndex];
            const title = conv.title || '(Untitled)';
            const createTime = conv.create_time ? new Date(conv.create_time * 1000) : null;
            
            let dateStr = '—';
            let timeStr = '—';
            if (createTime) {
                const dateObj = createTime;
                const month = String(dateObj.getMonth() + 1).padStart(2, '0');
                const date = String(dateObj.getDate()).padStart(2, '0');
                const year = dateObj.getFullYear();
                dateStr = `${month}/${date}/${year}`;
                
                const hours = String(dateObj.getHours()).padStart(2, '0');
                const minutes = String(dateObj.getMinutes()).padStart(2, '0');
                const ampm = dateObj.getHours() >= 12 ? 'PM' : 'AM';
                timeStr = `${hours}:${minutes} ${ampm}`;
            }

            document.getElementById('longestTitle').textContent = title;
            document.getElementById('longestMessages').textContent = maxMessages;
            document.getElementById('longestDate').textContent = dateStr;
            document.getElementById('longestTime').textContent = timeStr;
        }

        function updateCharts(stats) {
            updateCategoryChart();
            updateWordChart();
            updateRadarChart(stats);
            updateTimeSeriesChart(stats);
            updateDistributionChart(stats);
        }

        function updateWordChart() {
            const ctx = document.getElementById('wordChart').getContext('2d');

            // Determine scoped conversations
            let convIndices;
            if (currentFilter === 'total') {
                convIndices = parsedData.conversations.map((_, i) => i);
            } else {
                const year = parseInt(currentFilter);
                convIndices = parsedData.convYears[year] ? [...parsedData.convYears[year]] : [];
            }
            const convSet = new Set(convIndices);
            const totalConvs = convIndices.length;

            // Aggregate word stats for scoped conversations
            const scopedWords = Object.create(null);
            const { wordStats } = parsedData.convWordSets;

            for (const [word, stats] of Object.entries(wordStats)) {
                let count = 0;
                let convCount = 0;
                stats.convSet.forEach(ci => {
                    if (convSet.has(ci)) {
                        convCount++;
                    }
                });
                if (convCount > 0) {
                    // Recount occurrences only in scoped convs would be expensive,
                    // so use convCount for ranking (conversation coverage)
                    scopedWords[word] = { convCount, totalOccurrences: stats.count };
                }
            }

            // Sort by conversation coverage, take top 7
            const sorted = Object.entries(scopedWords)
                .sort((a, b) => b[1].convCount - a[1].convCount)
                .slice(0, 7);

            const labels = sorted.map(([w]) => w);
            const data = sorted.map(([, s]) => s.convCount);
            const pcts = sorted.map(([, s]) => totalConvs > 0 ? ((s.convCount / totalConvs) * 100).toFixed(1) : '0');

            const barShades = ['#132a13', '#31572c', '#4f772d', '#90a955', '#ecf39e', '#b5d565', '#90a955'];

            if (window.wordChartInstance) {
                window.wordChartInstance.destroy();
            }

            window.wordChartInstance = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels,
                    datasets: [{
                        label: 'Conversations containing word',
                        data,
                        backgroundColor: barShades,
                        borderRadius: 6,
                        borderSkipped: false
                    }]
                },
                options: {
                    indexAxis: 'y',
                    responsive: true,
                    maintainAspectRatio: true,
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            callbacks: {
                                label: function(context) {
                                    const idx = context.dataIndex;
                                    return `In ${data[idx]} of ${totalConvs} conversations (${pcts[idx]}%)`;
                                }
                            }
                        }
                    },
                    scales: {
                        x: {
                            beginAtZero: true,
                            title: {
                                display: true,
                                text: '# Conversations'
                            }
                        },
                        y: {
                            ticks: {
                                font: { size: 13, weight: '600' }
                            }
                        }
                    }
                }
            });
        }

        function updateRadarChart(stats) {
            const ctx = document.getElementById('radarChart').getContext('2d');

            // Determine scoped conversations and messages
            let convIndices, messages;
            if (currentFilter === 'total') {
                convIndices = parsedData.conversations.map((_, i) => i);
                messages = parsedData.allMessages;
            } else {
                const year = parseInt(currentFilter);
                convIndices = parsedData.convYears[year] ? [...parsedData.convYears[year]] : [];
                messages = parsedData.allMessages.filter(m => m.year === year);
            }

            const totalMsgs = messages.length;
            const totalConvs = convIndices.length;
            const activeDates = new Set(messages.map(m => m.dateStr));
            const activeDays = activeDates.size;

            // Day span
            const sortedDates = [...activeDates].sort();
            let daySpan = 1;
            if (sortedDates.length > 1) {
                const first = new Date(sortedDates[0]);
                const last = new Date(sortedDates[sortedDates.length - 1]);
                daySpan = (last - first) / (1000 * 60 * 60 * 24) + 1;
            }

            // Raw metrics
            const rawTokenCapHits = currentFilter === 'total'
                ? parsedData.allTokenCapHits.length
                : parsedData.allTokenCapHits.filter(t => t.year === parseInt(currentFilter)).length;
            const rawConsistency = daySpan > 0 ? (activeDays / daySpan) * 100 : 0;
            const rawDepth = totalConvs > 0 ? totalMsgs / totalConvs : 0;

            const hourCounts = Array(24).fill(0);
            messages.forEach(m => {
                hourCounts[m.date.getHours()]++;
            });
            const peakHourCount = Math.max(...hourCounts, 0);
            const peakHour = hourCounts.indexOf(peakHourCount);
            const rawPeakHourShare = totalMsgs > 0 ? (peakHourCount / totalMsgs) * 100 : 0;

            const formatHourLabel = (hour) => {
                const period = hour >= 12 ? 'PM' : 'AM';
                const hour12 = hour % 12 === 0 ? 12 : hour % 12;
                return `${hour12}:00 ${period}`;
            };

            // Top model used
            const scopedModelUsage = currentFilter === 'total'
                ? parsedData.allModelUsage
                : parsedData.allModelUsage.filter(m => m.year === parseInt(currentFilter));

            const modelCounts = {};
            scopedModelUsage.forEach(m => {
                modelCounts[m.model] = (modelCounts[m.model] || 0) + 1;
            });

            const topModelEntry = Object.entries(modelCounts).sort((a, b) => b[1] - a[1])[0] || null;
            const topModel = topModelEntry ? topModelEntry[0] : 'No model data';
            const topModelCount = topModelEntry ? topModelEntry[1] : 0;
            const totalModelMsgs = scopedModelUsage.length;
            const rawTopModelShare = totalModelMsgs > 0 ? (topModelCount / totalModelMsgs) * 100 : 0;

            const formatModelLabel = (model) => {
                if (!model || model === 'No model data') return model;
                return model.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
            };

            // Normalize to 0-10 with custom thresholds per axis
            const normalize = (val, min, max) => {
                const clamped = Math.max(min, Math.min(max, val));
                return ((clamped - min) / (max - min)) * 10;
            };

            const scores = [
                normalize(rawTokenCapHits, 0, 20),  // Token cap hits
                normalize(rawConsistency, 0, 100),   // Consistency
                normalize(rawDepth, 0, 40),          // Depth
                normalize(rawPeakHourShare, 0, 20),  // Most Active Time
                normalize(rawTopModelShare, 0, 100)  // Top model used
            ];

            const labels = ['Token Cap Hits', 'Usage Frequency', 'Chat Length', 'Most Active Time', 'Top Model Used'];
            const rawLabels = [
                `${rawTokenCapHits} hits`,
                `${rawConsistency.toFixed(0)}%`,
                `${rawDepth.toFixed(1)} msgs/conv`,
                `${formatHourLabel(peakHour)} (${rawPeakHourShare.toFixed(1)}%)`,
                `${formatModelLabel(topModel)} (${rawTopModelShare.toFixed(1)}%)`
            ];

            if (window.radarChartInstance) {
                window.radarChartInstance.destroy();
            }

            window.radarChartInstance = new Chart(ctx, {
                type: 'radar',
                data: {
                    labels,
                    datasets: [{
                        label: currentFilter === 'total' ? 'Overall' : currentFilter,
                        data: scores,
                        borderColor: '#4f772d',
                        backgroundColor: 'rgba(79, 119, 45, 0.1)',
                        borderWidth: 2,
                        pointBackgroundColor: '#31572c',
                        pointBorderColor: '#fff',
                        pointBorderWidth: 2,
                        pointRadius: 5
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        r: {
                            min: 0,
                            max: 10,
                            ticks: {
                                stepSize: 2,
                                backdropColor: 'transparent',
                                font: { size: 11 }
                            },
                            grid: {
                                color: '#90a955'
                            },
                            angleLines: {
                                color: '#90a955'
                            },
                            pointLabels: {
                                font: { size: 13, weight: '600' },
                                color: '#132a13'
                            }
                        }
                    },
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            titleFont: { size: 14, weight: 'bold' },
                            bodyFont: { size: 13 },
                            padding: 12,
                            callbacks: {
                                label: function(context) {
                                    const idx = context.dataIndex;
                                    const score = context.parsed.r.toFixed(1);
                                    return `${labels[idx]}: ${score}/10 (${rawLabels[idx]})`;
                                }
                            }
                        }
                    }
                }
            });

            // Update legend with descriptions and raw data
            const axisInfo = [
                {
                    name: 'Token Cap Hits',
                    desc: 'How many assistant responses ended due to max token limits.',
                    raw: `${rawTokenCapHits} max_tokens events`,
                    scale: '0 = 0 hits, 10 = 20+ hits'
                },
                {
                    name: 'Usage Frequency',
                    desc: 'How often you used ChatGPT during your active date range.',
                    raw: `${rawConsistency.toFixed(1)}% of days active (${activeDays} out of ${daySpan} days)`,
                    scale: '0 = 0%, 10 = 100%'
                },
                {
                    name: 'Chat Length',
                    desc: 'Average messages per conversation — the more you chat in each thread, the higher this is.',
                    raw: `${rawDepth.toFixed(1)} messages per conversation (${totalMsgs} msgs ÷ ${totalConvs} convs)`,
                    scale: '0 = 0 msgs/conv, 10 = 40+ msgs/conv'
                },
                {
                    name: 'Most Active Time',
                    desc: 'Your most active hour of the day, based on message timestamps.',
                    raw: `${formatHourLabel(peakHour)} with ${peakHourCount} messages (${rawPeakHourShare.toFixed(1)}% of all messages)`,
                    scale: '0 = no concentration, 10 = 20%+ of messages in one hour'
                },
                {
                    name: 'Top Model Used',
                    desc: 'The model you used most in this timeframe.',
                    raw: `${formatModelLabel(topModel)} with ${topModelCount} responses (${rawTopModelShare.toFixed(1)}% of assistant responses)`,
                    scale: '0 = no dominant model, 10 = one model accounts for 100%'
                }
            ];

            const legendEl = document.getElementById('radarLegend');
            legendEl.innerHTML = axisInfo.map(a =>
                    `<div style="margin-bottom: 8px; padding: 6px 0; border-bottom: 1px solid #f0f0f0;">`
                    + `<strong style="color: #111; font-size: 0.9em;">${a.name}</strong><br>`
                    + `<span style="color: #333; font-size: 0.85em;">${a.desc}</span>`
                    + `</div>`
                ).join('');

            syncRadarHeight();
        }

        function updateCategoryChart() {
            const ctx = document.getElementById('categoryChart').getContext('2d');

            // Determine which conversations are in scope
            let convIndices;
            if (currentFilter === 'total') {
                convIndices = parsedData.conversations.map((_, i) => i);
            } else {
                const year = parseInt(currentFilter);
                convIndices = parsedData.convYears[year] ? [...parsedData.convYears[year]] : [];
            }

            // Count categories
            const catCounts = {};
            convIndices.forEach(ci => {
                const cat = parsedData.convCategories[ci];
                catCounts[cat] = (catCounts[cat] || 0) + 1;
            });

            // Sort by count, take top 7 + Other
            const sorted = Object.entries(catCounts)
                .filter(([k]) => k !== 'Other')
                .sort((a, b) => b[1] - a[1]);

            const top7 = sorted.slice(0, 7);
            const restCount = sorted.slice(7).reduce((sum, [, c]) => sum + c, 0) + (catCounts['Other'] || 0);

            const labels = top7.map(([k]) => k);
            const data = top7.map(([, v]) => v);
            if (restCount > 0) {
                labels.push('Other');
                data.push(restCount);
            }

            const pieShades = ['#132a13', '#31572c', '#4f772d', '#90a955', '#ecf39e', '#b5d565', '#a3c962', '#90a955'];

            if (window.categoryChartInstance) {
                window.categoryChartInstance.destroy();
            }

            window.categoryChartInstance = new Chart(ctx, {
                type: 'pie',
                data: {
                    labels,
                    datasets: [{
                        data,
                        backgroundColor: pieShades.slice(0, labels.length),
                        borderColor: '#fff',
                        borderWidth: 2
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: true,
                    plugins: {
                        legend: {
                            position: 'bottom',
                            maxWidth: 400,
                            labels: {
                                padding: 8,
                                font: { size: 12 }
                            }
                        },
                        tooltip: {
                            callbacks: {
                                label: function(context) {
                                    const total = context.dataset.data.reduce((a, b) => a + b, 0);
                                    const pct = ((context.parsed / total) * 100).toFixed(1);
                                    return `${context.label}: ${context.parsed} (${pct}%)`;
                                }
                            }
                        }
                    }
                }
            });
        }

        function updateTimeSeriesChart(stats) {
            const ctx = document.getElementById('timeSeriesChart').getContext('2d');

            let labels, data, chartLabel;

            if (currentFilter === 'total') {
                // For total view: aggregate by month
                const sortedMonths = Object.keys(stats.messagesByMonth).sort();
                labels = sortedMonths;
                data = sortedMonths.map(m => stats.messagesByMonth[m]);
                chartLabel = 'Messages Per Month';
            } else {
                // For a specific year: show daily
                labels = stats.sortedDates;
                data = labels.map(d => stats.messagesByDate[d]);
                chartLabel = `Messages Per Day (${currentFilter})`;
            }

            if (window.timeSeriesChartInstance) {
                window.timeSeriesChartInstance.destroy();
            }

            window.timeSeriesChartInstance = new Chart(ctx, {
                type: 'line',
                data: {
                    labels,
                    datasets: [{
                        label: chartLabel,
                        data,
                        borderColor: '#4f772d',
                        backgroundColor: 'rgba(79, 119, 45, 0.1)',
                        borderWidth: 2,
                        fill: true,
                        tension: 0.4,
                        pointRadius: labels.length > 60 ? 1 : 3,
                        pointBackgroundColor: '#31572c',
                        pointBorderColor: '#fff',
                        pointBorderWidth: labels.length > 60 ? 0 : 2
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: true,
                    plugins: {
                        legend: {
                            display: true,
                            labels: { font: { size: 12 } }
                        }
                    },
                    scales: {
                        x: {
                            ticks: {
                                maxTicksAutoSkip: true,
                                maxRotation: 45
                            }
                        },
                        y: {
                            beginAtZero: true,
                            title: {
                                display: true,
                                text: 'Number of Messages'
                            }
                        }
                    }
                }
            });
        }

        function updateDistributionChart(stats) {
            const ctx = document.getElementById('distributionChart').getContext('2d');

            let labels, data, chartLabel;
            const barColors = [
                '#132a13', '#31572c', '#4f772d', '#90a955',
                '#ecf39e', '#b5d565', '#a3c962', '#90a955',
                '#7fa050', '#6e9143', '#5d8236', '#4c7329'
            ];

            if (currentFilter === 'total') {
                // For total: show yearly breakdown
                const years = parsedData.years;
                labels = years.map(String);
                data = years.map(y => {
                    return parsedData.allMessages.filter(m => m.year === y).length;
                });
                chartLabel = 'Messages Per Year';
            } else {
                // For a specific year: show monthly breakdown
                const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                                    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                const year = currentFilter;
                labels = [];
                data = [];
                for (let m = 1; m <= 12; m++) {
                    const key = `${year}-${String(m).padStart(2, '0')}`;
                    const count = stats.messagesByMonth[key] || 0;
                    labels.push(monthNames[m - 1]);
                    data.push(count);
                }
                chartLabel = `Messages Per Month (${year})`;
            }

            if (window.distributionChartInstance) {
                window.distributionChartInstance.destroy();
            }

            window.distributionChartInstance = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels,
                    datasets: [{
                        label: chartLabel,
                        data,
                        backgroundColor: barColors.slice(0, labels.length),
                        borderRadius: 8,
                        borderSkipped: false
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: true,
                    plugins: {
                        legend: { display: false }
                    },
                    scales: {
                        y: { beginAtZero: true }
                    }
                }
            });
        }

        function showError(message) {
            document.getElementById('error').innerHTML = `<div class="error">${message}</div>`;
            document.getElementById('loading').style.display = 'none';
            document.getElementById('content').style.display = 'none';
        }