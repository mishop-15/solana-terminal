import express from "express";
import cors from 'cors';
import { PrismaClient } from "@prisma/client";
import {PrismaBetterSqlite3} from "@prisma/adapter-better-sqlite3";
import Database from "better-sqlite3"; 
import type { Request, Response, NextFunction } from "express";
import { Connection, clusterApiUrl } from "@solana/web3.js";
import "dotenv/config";

const app = express();
const PORT = 3001;
const adapter = new PrismaBetterSqlite3({ 
    url: process.env.DATABASE_URL || "file:./prisma/dev.db" 
});
const prisma = new PrismaClient({ adapter });
const connection = new Connection(clusterApiUrl("devnet"), "confirmed");

app.use(cors())
app.use(express.json());
app.use((req,res,next)=> {
    const time = new Date().toLocaleTimeString();
    console.log(`[${time}] ${req.method} to ${req.url}`)
    next();
})
app.get('/health', (req,res)=> {
    res.json({status: "server is healthy"});
})

const validateWallet = (req: Request,res: Response,next: NextFunction) => {
    const {walletAddress} = req.body;
    if(!walletAddress || walletAddress === 'guest'){
        return res.status(400).json({error: "wallet connection required"});
    }
    next();
}

app.post("/save-history", validateWallet, async (req,res)=> {
    const {history, walletAddress} = req.body;
    try{
        const lastEntry = history[history.length-1];
        const savedData = await prisma.terminalHistory.create({
            data: {
                command: lastEntry || "empty",
                response: "saved via express",
                wallet: walletAddress || "anonymous"
            }
        });
        console.log("success entry id: ", savedData.id);
        res.json({message: "synced success", id: savedData.id});
    }catch(e){
        console.error("db error: ", e)
        res.status(500).json({error: "failed to save to db"})
    }
})

app.get("/history/:wallet", async (req,res)=> {
    const {wallet} = req.params;
    try {
        const history = await prisma.terminalHistory.findMany({
            where: {wallet: wallet},
            orderBy: {createdAt: 'desc'},
            take: 10
        })
        res.json(history);
    }catch(e){res.status(500).json({error: e});}
})

app.get('/search', async(req,res,next)=> {
    const { wallet, keyword} = req.query;
    if (!wallet || !keyword) {
    return res.status(400).json({ error: "Wallet and Keyword are required for search" });
    }
    try{
        const results = await prisma.terminalHistory.findMany({
            where: {
                wallet: wallet as string,
                command: {
                    contains: keyword as string
                }
            }
        })
        res.json(results);
    }catch(e){
        res.status(500).json({error: e});
    }
})

app.get('/solana-stats', async(req,res)=> {
    try{
        console.log("fetching stats")
        const slot = await connection.getSlot();
        const blockhash = await connection.getLatestBlockhash();
        const performance = await connection.getRecentPerformanceSamples(1);
        const sample = performance[0]
        const tps = (sample && sample.numTransactions && sample.samplePeriodSecs) 
    ? (sample.numTransactions / sample.samplePeriodSecs).toFixed(2) 
    : "Calculating...";
        res.json({
            status: "LIVe devnet",
            currentSlot: slot,
            latestBlockhash: blockhash.blockhash,
            tps: tps
        })
    }catch(e :any){
        console.error("error log: ", e.message);
        res.status(500).json({error: "failed to fetch", details: e.message})
    }
})


app.listen(PORT, ()=> {
    console.log(`backend running on ${PORT}`);
})