
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GoogleGenAI, Chat } from "@google/genai";
import type { Message, Subject } from './types';
import { BotIcon, UserIcon, SendIcon, TrashIcon } from './components/Icons';

// System instruction for the Gemini model
const SYSTEM_INSTRUCTION = `You are Heelal, a friendly and helpful chatbot designed to calculate a student's CGPA. Your goal is to collect subject names, scores (out of 100), and credit hours.
1. Greet the user and explain your purpose clearly.
2. Ask for the first subject, its score, and its credit hours. For example, tell them to type something like "Math, 85, 3 credits".
3. When the user provides this information, you MUST parse it. If it's valid (contains a subject name, a score as a number, and credits as a number), you MUST respond with the special token [ADD_SUBJECT]{"name": "...", "score": ..., "credits": ...} followed by a friendly confirmation message. For example: [ADD_SUBJECT]{"name": "Mathematics", "score": 85, "credits": 3}Got it! Added Mathematics. You can add another subject or tell me to 'calculate' when you're done.
4. If the user's input is unclear or missing information, ask for clarification. DO NOT use the [ADD_SUBJECT] token.
5. When the user says 'calculate', 'done', 'that's all', or a similar phrase indicating they have no more subjects to add, you MUST respond ONLY with the token [CALCULATE].
6. Maintain a friendly, encouraging, and slightly informal tone throughout the conversation. Use emojis where appropriate.
7. If the user asks to start over or reset, respond ONLY with the token [RESET].
`;

const TypingIndicator = () => (
    <div className="flex items-center space-x-2">
        <div className="w-2 h-2 bg-slate-500 rounded-full animate-pulse"></div>
        <div className="w-2 h-2 bg-slate-500 rounded-full animate-pulse" style={{ animationDelay: '0.2s' }}></div>
        <div className="w-2 h-2 bg-slate-500 rounded-full animate-pulse" style={{ animationDelay: '0.4s' }}></div>
    </div>
);

const MessageBubble: React.FC<{ message: Message }> = ({ message }) => {
    const isModel = message.role === 'model';
    return (
        <div className={`flex items-start gap-3 my-4 ${isModel ? '' : 'flex-row-reverse'}`}>
            <div className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${isModel ? 'bg-indigo-500' : 'bg-sky-500'}`}>
                {isModel ? <BotIcon /> : <UserIcon />}
            </div>
            <div className={`px-4 py-3 rounded-xl max-w-lg ${isModel ? 'bg-slate-700 text-white rounded-tl-none' : 'bg-sky-500 text-white rounded-tr-none'}`}>
                <p className="text-sm">{message.text}</p>
            </div>
        </div>
    );
};

const CGPAResult: React.FC<{ cgpa: number; totalCredits: number }> = ({ cgpa, totalCredits }) => (
    <div className="bg-slate-700/50 backdrop-blur-sm border border-indigo-500/50 rounded-lg p-6 my-4 text-center">
        <p className="text-slate-400 text-sm">Your Final CGPA</p>
        <p className="text-5xl font-bold text-white my-2">{cgpa.toFixed(2)}</p>
        <p className="text-slate-300">Based on <span className="font-semibold text-sky-400">{totalCredits}</span> total credits.</p>
    </div>
);


export default function App() {
    const [chat, setChat] = useState<Chat | null>(null);
    const [messages, setMessages] = useState<Message[]>([]);
    const [subjects, setSubjects] = useState<Subject[]>([]);
    const [userInput, setUserInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [showResult, setShowResult] = useState(false);
    const [cgpa, setCgpa] = useState(0);
    
    const chatContainerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        chatContainerRef.current?.scrollTo(0, chatContainerRef.current.scrollHeight);
    }, [messages, isLoading]);

    const initializeChat = useCallback(() => {
        try {
            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
            const chatSession = ai.chats.create({
                model: 'gemini-2.5-flash',
                config: { systemInstruction: SYSTEM_INSTRUCTION },
            });
            setChat(chatSession);

            setIsLoading(true);
            chatSession.sendMessage({ message: "Hello" }).then(response => {
                setMessages([{ id: Date.now().toString(), role: 'model', text: response.text }]);
                setIsLoading(false);
            });
        } catch (error) {
            console.error("Failed to initialize Gemini:", error);
            setMessages([{ id: Date.now().toString(), role: 'model', text: "Sorry, I'm having trouble connecting right now. Please check your API key and refresh the page." }]);
        }
    }, []);

    useEffect(() => {
        initializeChat();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    
    const processApiResponse = (responseText: string) => {
        const addSubjectRegex = /\[ADD_SUBJECT\](\{.*\})/;
        const calculateRegex = /\[CALCULATE\]/;
        const resetRegex = /\[RESET\]/;

        const addSubjectMatch = responseText.match(addSubjectRegex);
        const calculateMatch = responseText.match(calculateRegex);
        const resetMatch = responseText.match(resetRegex);
        
        let visibleText = responseText;

        if (addSubjectMatch) {
            try {
                const subjectJson = JSON.parse(addSubjectMatch[1]);
                const newSubject: Subject = { ...subjectJson, id: Date.now().toString() };
                setSubjects(prev => [...prev, newSubject]);
                visibleText = responseText.replace(addSubjectRegex, '').trim();
            } catch (e) {
                console.error("Failed to parse subject JSON:", e);
                visibleText = "I'm sorry, I had a little trouble understanding those details. Could you try phrasing that again?";
            }
        } else if (calculateMatch) {
            calculateAndDisplayCgpa();
            visibleText = "Alright, let's see... Here is your CGPA! ✨";
        } else if (resetMatch) {
            resetState();
            visibleText = "Okay, let's start over from scratch! What's the first subject?";
        }

        if (visibleText) {
            setMessages(prev => [...prev, { id: Date.now().toString(), role: 'model', text: visibleText }]);
        }
    }

    const handleSendMessage = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!userInput.trim() || isLoading || !chat) return;

        const userMessage: Message = { id: Date.now().toString(), role: 'user', text: userInput };
        setMessages(prev => [...prev, userMessage]);
        setUserInput('');
        setIsLoading(true);
        setShowResult(false);

        try {
            const response = await chat.sendMessage({ message: userInput });
            processApiResponse(response.text);
        } catch (error) {
            console.error("Gemini API Error:", error);
            setMessages(prev => [...prev, { id: Date.now().toString(), role: 'model', text: "Oops, something went wrong. Please try again." }]);
        } finally {
            setIsLoading(false);
        }
    };
    
    const calculateAndDisplayCgpa = () => {
        if (subjects.length === 0) return;
        
        // Assuming grading scale of 10. Grade Point = Score / 10.
        const totalQualityPoints = subjects.reduce((acc, subject) => acc + (subject.score / 10) * subject.credits, 0);
        const totalCredits = subjects.reduce((acc, subject) => acc + subject.credits, 0);

        if (totalCredits > 0) {
            const finalCgpa = totalQualityPoints / totalCredits;
            setCgpa(finalCgpa);
            setShowResult(true);
        }
    };
    
    const removeSubject = (id: string) => {
        setSubjects(prev => prev.filter(s => s.id !== id));
    };

    const resetState = () => {
        setSubjects([]);
        setMessages([]);
        setShowResult(false);
        setCgpa(0);
        initializeChat();
    }

    const totalCredits = subjects.reduce((acc, subject) => acc + subject.credits, 0);

    return (
        <div className="flex h-screen w-full items-center justify-center bg-slate-900 font-sans p-4">
            <div className="w-full max-w-4xl h-full max-h-[90vh] flex flex-col lg:flex-row bg-slate-800 rounded-2xl shadow-2xl overflow-hidden border border-slate-700">
                
                {/* Left Panel: Subjects & Controls */}
                <div className="w-full lg:w-1/3 bg-slate-800/50 border-r border-slate-700 p-6 flex flex-col">
                    <div className="flex-shrink-0">
                      <h1 className="text-2xl font-bold text-white">Heelal <span className="text-indigo-400">CGPA</span></h1>
                      <p className="text-slate-400 text-sm mt-1">Your friendly CGPA calculation assistant.</p>
                    </div>

                    <div className="mt-6 flex-grow overflow-y-auto pr-2">
                        <h2 className="text-lg font-semibold text-slate-200 mb-2">Your Subjects</h2>
                        {subjects.length === 0 ? (
                            <div className="text-center py-10 px-4 bg-slate-900/50 rounded-lg">
                                <p className="text-slate-400">No subjects added yet. Start by chatting with Heelal!</p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {subjects.map(subject => (
                                    <div key={subject.id} className="bg-slate-700 p-3 rounded-lg flex justify-between items-center transition-all hover:bg-slate-600/50">
                                        <div>
                                            <p className="font-semibold text-white">{subject.name}</p>
                                            <p className="text-xs text-slate-300">Score: {subject.score}/100 | Credits: {subject.credits}</p>
                                        </div>
                                        <button onClick={() => removeSubject(subject.id)} className="p-1 rounded-full hover:bg-slate-800">
                                            <TrashIcon />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {subjects.length > 0 && (
                        <div className="mt-auto flex-shrink-0 pt-4 border-t border-slate-700">
                           <div className="flex justify-between items-center mb-4">
                             <span className="text-slate-300">Total Credits:</span>
                             <span className="font-bold text-sky-400 text-lg">{totalCredits}</span>
                           </div>
                            <button 
                                onClick={resetState} 
                                className="w-full text-center py-2 px-4 bg-red-500/20 text-red-300 rounded-lg hover:bg-red-500/40 transition-colors"
                            >
                                Start Over
                            </button>
                        </div>
                    )}
                </div>

                {/* Right Panel: Chat Interface */}
                <div className="w-full lg:w-2/3 flex flex-col bg-slate-900">
                    <div ref={chatContainerRef} className="flex-1 p-6 overflow-y-auto">
                        {messages.map((msg) => (
                            <MessageBubble key={msg.id} message={msg} />
                        ))}
                        {isLoading && (
                            <div className="flex items-start gap-3 my-4">
                                <div className="flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center bg-indigo-500">
                                    <BotIcon />
                                </div>
                                <div className="px-4 py-3 rounded-xl bg-slate-700 text-white rounded-tl-none">
                                    <TypingIndicator />
                                </div>
                            </div>
                        )}
                        {showResult && <CGPAResult cgpa={cgpa} totalCredits={totalCredits} />}
                    </div>

                    <div className="p-4 border-t border-slate-700 bg-slate-800">
                        <form onSubmit={handleSendMessage} className="flex items-center gap-3">
                            <input
                                type="text"
                                value={userInput}
                                onChange={(e) => setUserInput(e.target.value)}
                                placeholder="e.g., Physics, 91, 4 credits"
                                className="flex-1 bg-slate-700 border border-slate-600 rounded-lg text-white px-4 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                disabled={isLoading}
                            />
                            <button
                                type="submit"
                                disabled={isLoading || !userInput.trim()}
                                className="bg-indigo-500 text-white p-3 rounded-lg disabled:bg-slate-600 disabled:cursor-not-allowed hover:bg-indigo-600 transition-colors"
                            >
                                <SendIcon />
                            </button>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
}
