package com.example

import com.example.player.YouTubeUrlParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class YouTubeUrlParserTest {

    @Test
    fun `extractVideoId supports standard, mobile, music, shorts, live, embed, and youtu_be links`() {
        val expected = "dQw4w9WgXcQ"
        assertEquals(expected, YouTubeUrlParser.extractVideoId("https://www.youtube.com/watch?v=$expected"))
        assertEquals(expected, YouTubeUrlParser.extractVideoId("https://m.youtube.com/watch?v=$expected&t=42s"))
        assertEquals(expected, YouTubeUrlParser.extractVideoId("https://music.youtube.com/watch?v=$expected&list=RD123"))
        assertEquals(expected, YouTubeUrlParser.extractVideoId("https://youtu.be/$expected?si=abc123"))
        assertEquals(expected, YouTubeUrlParser.extractVideoId("https://www.youtube.com/shorts/$expected?feature=share"))
        assertEquals(expected, YouTubeUrlParser.extractVideoId("https://www.youtube.com/live/$expected"))
        assertEquals(expected, YouTubeUrlParser.extractVideoId("https://www.youtube-nocookie.com/embed/$expected"))
        assertEquals(expected, YouTubeUrlParser.extractVideoId(expected))
        assertEquals(expected, YouTubeUrlParser.extractVideoId("Check this out: https://youtu.be/$expected awesome!"))
    }

    @Test
    fun `extractVideoId rejects blank, short, spoofed, and malformed inputs`() {
        assertNull(YouTubeUrlParser.extractVideoId(null))
        assertNull(YouTubeUrlParser.extractVideoId(""))
        assertNull(YouTubeUrlParser.extractVideoId("   "))
        assertNull(YouTubeUrlParser.extractVideoId("https://example.com/watch?v=short"))
        assertNull(YouTubeUrlParser.extractVideoId("https://youtube.com/watch?v=toolongvideoid123"))
        assertNull(YouTubeUrlParser.extractVideoId("javascript:alert(1)"))
        assertNull(YouTubeUrlParser.extractVideoId("not a valid youtube id"))
    }

    @Test
    fun `url builders produce authenticated clean embed and canonical mobile watch URLs`() {
        val id = "dQw4w9WgXcQ"
        val embed = YouTubeUrlParser.buildCleanEmbedUrl(id)
        assertTrue(embed.startsWith("https://www.youtube.com/embed/$id?"))
        assertEquals("https://m.youtube.com/watch?v=$id", YouTubeUrlParser.buildMobileWatchUrl(id))
        assertEquals("https://youtu.be/$id", YouTubeUrlParser.buildShareUrl(id))
    }
}
