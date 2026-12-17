package com.example

import com.example.data.model.ChatAuthorBadge
import com.example.data.remote.YouTubeEngagementRepository
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class YouTubeEngagementRepositoryTest {

    private val repo = YouTubeEngagementRepository()

    @Test
    fun parseBootstrapJson_extractsCommentsSortTokensCountAndLiveChat() {
        val raw = """
            {
              "engagementPanels": [
                {
                  "engagementPanelSectionListRenderer": {
                    "panelIdentifier": "engagement-panel-comments-section",
                    "header": {
                      "engagementPanelTitleHeaderRenderer": {
                        "contextualInfo": { "runs": [ { "text": "2,4 N" } ] },
                        "menu": {
                          "sortFilterSubMenuRenderer": {
                            "subMenuItems": [
                              {
                                "title": "Hàng đầu",
                                "serviceEndpoint": {
                                  "continuationCommand": { "token": "TOP_TOKEN_1" }
                                }
                              },
                              {
                                "title": "Mới nhất",
                                "serviceEndpoint": {
                                  "continuationCommand": { "token": "NEWEST_TOKEN_2" }
                                }
                              }
                            ]
                          }
                        }
                      }
                    },
                    "content": {
                      "sectionListRenderer": {
                        "contents": [
                          {
                            "itemSectionRenderer": {
                              "sectionIdentifier": "comment-item-section",
                              "contents": [
                                {
                                  "continuationItemRenderer": {
                                    "continuationEndpoint": {
                                      "continuationCommand": { "token": "INIT_COMMENT_TOKEN" }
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
              ],
              "contents": {
                "twoColumnWatchNextResults": {
                  "conversationBar": {
                    "liveChatRenderer": {
                      "isReplay": false,
                      "continuations": [
                        {
                          "reloadContinuationData": {
                            "continuation": "LIVE_CHAT_INIT_TOKEN"
                          }
                        }
                      ]
                    }
                  }
                }
              }
            }
        """.trimIndent()

        val result = repo.parseBootstrapJson(raw)
        assertEquals("INIT_COMMENT_TOKEN", result.commentsContinuation)
        assertEquals("TOP_TOKEN_1", result.topCommentsContinuation)
        assertEquals("NEWEST_TOKEN_2", result.newestCommentsContinuation)
        assertEquals("2,4 N", result.commentsCountText)
        assertFalse(result.commentsDisabled)
        assertEquals("LIVE_CHAT_INIT_TOKEN", result.liveChatContinuation)
        assertFalse(result.isLiveChatReplay)
    }

    @Test
    fun parseBootstrapJson_detectsCommentsDisabledAndReplayChat() {
        val raw = """
            {
              "contents": {
                "twoColumnWatchNextResults": {
                  "results": {
                    "results": {
                      "contents": [
                        {
                          "itemSectionRenderer": {
                            "sectionIdentifier": "comment-item-section",
                            "contents": [
                              {
                                "messageRenderer": {
                                  "text": { "simpleText": "Comments are turned off." }
                                }
                              }
                            ]
                          }
                        }
                      ]
                    }
                  },
                  "conversationBar": {
                    "liveChatRenderer": {
                      "isReplay": true,
                      "continuations": [
                        {
                          "liveChatReplayContinuationData": {
                            "continuation": "REPLAY_TOKEN_99"
                          }
                        }
                      ]
                    }
                  }
                }
              }
            }
        """.trimIndent()

        val result = repo.parseBootstrapJson(raw)
        assertNull(result.commentsContinuation)
        assertTrue(result.commentsDisabled)
        assertEquals("REPLAY_TOKEN_99", result.liveChatContinuation)
        assertTrue(result.isLiveChatReplay)
    }

    @Test
    fun parseCommentsJson_supportsModernEntityStoreAndLegacyRendererWithPagination() {
        val raw = """
            {
              "frameworkUpdates": {
                "entityBatchUpdate": {
                  "mutations": [
                    {
                      "entityKey": "COMMENT_KEY_1",
                      "payload": {
                        "commentEntityPayload": {
                          "key": "COMMENT_KEY_1",
                          "properties": {
                            "commentId": "UgzModern1",
                            "content": { "content": "Video quá hay và mượt mà!" },
                            "publishedTime": "2 giờ trước"
                          },
                          "author": {
                            "displayName": "@ChannelCreator",
                            "avatarThumbnailUrl": "//yt3.ggpht.com/avatar_creator.jpg",
                            "isCreator": true
                          },
                          "toolbar": {
                            "likeCountNotliked": "1,5 N",
                            "replyCount": "12"
                          }
                        }
                      }
                    },
                    {
                      "entityKey": "TOOLBAR_KEY_1",
                      "payload": {
                        "engagementToolbarStateEntityPayload": {
                          "key": "TOOLBAR_KEY_1",
                          "heartState": "TOOLBAR_HEART_STATE_HEARTED"
                        }
                      }
                    }
                  ]
                }
              },
              "onResponseReceivedEndpoints": [
                {
                  "reloadContinuationItemsCommand": {
                    "continuationItems": [
                      {
                        "commentsHeaderRenderer": {
                          "countText": { "runs": [ { "text": "350" }, { "text": " bình luận" } ] }
                        }
                      },
                      {
                        "commentThreadRenderer": {
                          "commentViewModel": {
                            "commentViewModel": {
                              "commentKey": "COMMENT_KEY_1",
                              "toolbarStateKey": "TOOLBAR_KEY_1",
                              "pinnedText": "Đã ghim bởi @ChannelCreator"
                            }
                          },
                          "replies": {
                            "commentRepliesRenderer": {
                              "contents": [
                                {
                                  "continuationItemRenderer": {
                                    "continuationEndpoint": {
                                      "continuationCommand": { "token": "REPLIES_TOKEN_1" }
                                    }
                                  }
                                }
                              ]
                            }
                          }
                        }
                      },
                      {
                        "commentThreadRenderer": {
                          "comment": {
                            "commentRenderer": {
                              "commentId": "UgzLegacy2",
                              "authorText": { "simpleText": "Viewer Legacy" },
                              "authorThumbnail": {
                                "thumbnails": [
                                  { "url": "http://insecure.example/bad.jpg" }
                                ]
                              },
                              "contentText": { "runs": [ { "text": "Bình luận kiểu cũ vẫn hoạt động tốt." } ] },
                              "publishedTimeText": { "runs": [ { "text": "1 ngày trước" } ] },
                              "voteCount": { "simpleText": "42" },
                              "replyCount": 3
                            }
                          }
                        }
                      },
                      {
                        "continuationItemRenderer": {
                          "continuationEndpoint": {
                            "continuationCommand": { "token": "NEXT_PAGE_TOKEN" }
                          }
                        }
                      }
                    ]
                  }
                }
              ]
            }
        """.trimIndent()

        val page = repo.parseCommentsJson(raw)
        assertEquals("350 bình luận", page.totalCountText)
        assertEquals("NEXT_PAGE_TOKEN", page.nextContinuation)
        assertEquals(2, page.comments.size)

        val modern = page.comments[0]
        assertEquals("UgzModern1", modern.id)
        assertEquals("@ChannelCreator", modern.authorName)
        assertEquals("https://yt3.ggpht.com/avatar_creator.jpg", modern.authorAvatarUrl)
        assertEquals("Video quá hay và mượt mà!", modern.text)
        assertEquals("1,5 N", modern.likeCountText)
        assertEquals("12", modern.replyCountText)
        assertTrue(modern.isPinned)
        assertTrue(modern.isChannelOwner)
        assertTrue(modern.isHearted)
        assertEquals("REPLIES_TOKEN_1", modern.repliesContinuationToken)

        val legacy = page.comments[1]
        assertEquals("UgzLegacy2", legacy.id)
        assertEquals("Viewer Legacy", legacy.authorName)
        assertEquals("", legacy.authorAvatarUrl) // cleartext HTTP blocked
        assertEquals("42", legacy.likeCountText)
        assertEquals("3", legacy.replyCountText)
    }

    @Test
    fun parseLiveChatJson_parsesTextSuperChatMembershipAndClampsPollingInterval() {
        val raw = """
            {
              "continuationContents": {
                "liveChatContinuation": {
                  "actions": [
                    {
                      "addChatItemAction": {
                        "item": {
                          "liveChatTextMessageRenderer": {
                            "id": "chat_1",
                            "authorName": { "simpleText": "Streamer Pro" },
                            "authorPhoto": {
                              "thumbnails": [ { "url": "https://yt3.ggpht.com/owner.jpg" } ]
                            },
                            "timestampText": { "simpleText": "12:34" },
                            "authorBadges": [
                              {
                                "liveChatAuthorBadgeRenderer": {
                                  "icon": { "iconType": "OWNER" }
                                }
                              }
                            ],
                            "message": {
                              "runs": [
                                { "text": "Chào mọi người " },
                                { "emoji": { "emojiId": "🔥", "isCustomEmoji": false } }
                              ]
                            }
                          }
                        }
                      }
                    },
                    {
                      "addChatItemAction": {
                        "item": {
                          "liveChatPaidMessageRenderer": {
                            "id": "chat_super_2",
                            "authorName": { "simpleText": "Fan cứng" },
                            "purchaseAmountText": { "simpleText": "50.000 ₫" },
                            "headerBackgroundColor": 4294951175,
                            "message": { "runs": [ { "text": "Ủng hộ kênh!" } ] }
                          }
                        }
                      }
                    },
                    {
                      "replayChatItemAction": {
                        "actions": [
                          {
                            "addChatItemAction": {
                              "item": {
                                "liveChatMembershipItemRenderer": {
                                  "id": "chat_member_3",
                                  "authorName": { "simpleText": "Hội viên mới" },
                                  "headerSubtext": { "simpleText": "Chào mừng hội viên mới!" }
                                }
                              }
                            }
                          }
                        ]
                      }
                    }
                  ],
                  "continuations": [
                    {
                      "invalidationContinuationData": {
                        "continuation": "NEXT_LIVE_TOKEN",
                        "timeoutMs": 500
                      }
                    }
                  ]
                }
              }
            }
        """.trimIndent()

        val batch = repo.parseLiveChatJson(raw)
        assertEquals("NEXT_LIVE_TOKEN", batch.nextContinuation)
        // Too-small 500ms server hint is safely clamped to >= 3000ms
        assertEquals(3_000L, batch.pollIntervalMs)
        assertEquals(3, batch.messages.size)

        val ownerMsg = batch.messages[0]
        assertEquals("chat_1", ownerMsg.id)
        assertEquals(ChatAuthorBadge.OWNER, ownerMsg.badge)
        assertEquals("Chào mọi người 🔥", ownerMsg.message)
        assertEquals("12:34", ownerMsg.timestampText)

        val superChat = batch.messages[1]
        assertTrue(superChat.isSuperChat)
        assertEquals("50.000 ₫", superChat.superChatAmount)
        assertEquals("Ủng hộ kênh!", superChat.message)

        val memberMsg = batch.messages[2]
        assertTrue(memberMsg.isMembership)
        assertEquals(ChatAuthorBadge.MEMBER, memberMsg.badge)
        assertEquals("Chào mừng hội viên mới!", memberMsg.message)
    }

    @Test
    fun liveChatUiState_isActiveLiveStream_onlyTrueForLiveStreamsNotReplaysOrNormalVideos() {
        val normalVideo = com.example.data.model.LiveChatUiState(isAvailable = false, isReplay = false)
        val endedReplay = com.example.data.model.LiveChatUiState(isAvailable = true, isReplay = true)
        val activeLive = com.example.data.model.LiveChatUiState(isAvailable = true, isReplay = false)

        assertFalse(normalVideo.isActiveLiveStream)
        assertFalse(endedReplay.isActiveLiveStream)
        assertTrue(activeLive.isActiveLiveStream)
    }
}
