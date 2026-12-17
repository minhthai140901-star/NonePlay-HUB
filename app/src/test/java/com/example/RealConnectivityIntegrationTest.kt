package com.example

import com.example.data.remote.ConnectionDiagnosticsService
import com.example.data.remote.YouTubeAccountApiRepository
import com.example.data.remote.YouTubeDiscoveryRepository
import com.example.util.NetworkErrorMapper
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import javax.net.ssl.SSLException

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class RealConnectivityIntegrationTest {

    @Test
    fun `maps network exceptions to localized user-friendly messages`() {
        val dnsVi = NetworkErrorMapper.toUserMessage(UnknownHostException("www.youtube.com"), "vi")
        assertTrue(dnsVi.contains("mạng", ignoreCase = true))

        val timeoutEn = NetworkErrorMapper.toUserMessage(SocketTimeoutException("timeout"), "en")
        assertTrue(timeoutEn.contains("timed out", ignoreCase = true))

        val sslVi = NetworkErrorMapper.toUserMessage(SSLException("handshake"), "vi")
        assertTrue(sslVi.contains("an toàn", ignoreCase = true))

        val rateLimitVi = NetworkErrorMapper.toUserMessage(IllegalStateException("HTTP 429"), "vi")
        assertTrue(rateLimitVi.contains("giới hạn", ignoreCase = true))
    }

    @Test
    fun `parses both InnerTube and web search json structures cleanly`() {
        val sampleJson = JSONObject(
            """
            {
              "contents": {
                "twoColumnSearchResultsRenderer": {
                  "primaryContents": {
                    "sectionListRenderer": {
                      "contents": [
                        {
                          "itemSectionRenderer": {
                            "contents": [
                              {
                                "promotedSparklesWebRenderer": { "title": { "simpleText": "AD" } }
                              },
                              {
                                "videoRenderer": {
                                  "videoId": "jfKfPfyJRdk",
                                  "title": { "runs": [ { "text": "lofi hip hop radio" } ] },
                                  "ownerText": { "runs": [ { "text": "Lofi Girl" } ] },
                                  "lengthText": { "simpleText": "LIVE" },
                                  "shortViewCountText": { "simpleText": "25K watching" },
                                  "thumbnail": {
                                    "thumbnails": [
                                      { "url": "https://i.ytimg.com/vi/jfKfPfyJRdk/hq720.jpg", "width": 720, "height": 404 }
                                    ]
                                  }
                                }
                              }
                            ]
                          }
                        }
                      ]
                    }
                  }
                }
              }
            }
            """.trimIndent()
        )
        val parsed = YouTubeDiscoveryRepository().parseSearchResults(sampleJson, 10)
        assertEquals(1, parsed.size)
        assertEquals("jfKfPfyJRdk", parsed[0].id)
        assertEquals("lofi hip hop radio", parsed[0].title)
        assertEquals("Lofi Girl", parsed[0].channelName)
    }

    @Test
    fun `parses official YouTube channel Atom RSS XML cleanly`() {
        val sampleXml = """
            <?xml version="1.0" encoding="UTF-8"?>
            <feed xmlns:yt="http://www.youtube.com/xml/schemas/2015">
              <title>Lofi Girl</title>
              <entry>
                <yt:videoId>jfKfPfyJRdk</yt:videoId>
                <title>lofi hip hop radio - beats to relax/study to</title>
                <author><name>Lofi Girl</name></author>
                <published>2025-01-10T12:00:00+00:00</published>
              </entry>
            </feed>
        """.trimIndent()
        val parsed = YouTubeAccountApiRepository().parseChannelAtomFeed(sampleXml)
        assertEquals(1, parsed.size)
        assertEquals("jfKfPfyJRdk", parsed[0].id)
        assertEquals("Lofi Girl", parsed[0].channelName)
    }

    @Test
    fun `probes all real live YouTube and Google endpoints end-to-end`() = runBlocking {
        val service = ConnectionDiagnosticsService()
        val report = service.runFullLiveProbe(languageCode = "vi")

        println("=== NONEPLAY LIVE CONNECTIVITY PROBE REPORT ===")
        report.checks.forEach { check ->
            println(
                "[${if (check.success) "PASS" else "FAIL"}] ${check.id} | " +
                    "${check.latencyMs}ms | ${check.detail}"
            )
        }
        println("SUMMARY: ${report.passedCount}/${report.totalCount} endpoints passed")
        println("===============================================")

        assertEquals(8, report.totalCount)
        assertTrue(
            "Expected all 8 live YouTube/Google endpoints to succeed, got ${report.passedCount}/${report.totalCount}: " +
                report.checks.filterNot { it.success }.joinToString { "${it.id}(${it.detail})" },
            report.allPassed
        )
    }
}
