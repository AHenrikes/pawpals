-- Keep the shared online-status channel visible only to signed-in members.
CREATE POLICY "Authenticated members can read message presence"
ON realtime.messages FOR SELECT TO authenticated
USING (realtime.topic() = 'presence:online' AND extension = 'presence');

CREATE POLICY "Authenticated members can publish message presence"
ON realtime.messages FOR INSERT TO authenticated
WITH CHECK (realtime.topic() = 'presence:online' AND extension = 'presence');
