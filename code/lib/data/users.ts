import { connectToDatabase } from "@/database/mongoose";

/**
 * Users who should get the daily news email: only those who have confirmed their email address.
 * Server-only (used by the Inngest job). Deliberately not in a 'use server' file, which would make
 * it a publicly callable endpoint.
 */
export const getVerifiedUsersForNewsEmail = async () => {
    try {
        const mongoose = await connectToDatabase();
        const db = mongoose.connection.db;
        if(!db) throw new Error('Mongoose connection not connected');

        const users = await db.collection('user').find(
            { email: { $exists: true, $ne: null }, emailVerified: true },
            { projection: { _id: 1, id: 1, email: 1, name: 1 }}
        ).toArray();

        return users.filter((user) => user.email && user.name).map((user) => ({
            id: user.id || user._id?.toString() || '',
            email: user.email,
            name: user.name
        }))
    } catch (e) {
        console.error('Error fetching users for news email:', e)
        return []
    }
}
