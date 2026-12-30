package app.noneplay;

import android.accounts.Account;
import android.content.Intent;
import android.content.IntentSender;
import android.util.Log;

import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.common.api.Scope;
import com.google.android.gms.tasks.OnFailureListener;
import com.google.android.gms.tasks.OnSuccessListener;

import java.util.Arrays;
import java.util.List;

/** Gets a Google token on the phone, straight from Google Play services. Nothing is stored here. Main thread only. */
final class GoogleAccount {
    static final int REQUEST = 41;
    private static final List<Scope> SCOPES = Arrays.asList(new Scope("openid"), new Scope("email"),
            new Scope("profile"), new Scope("https://www.googleapis.com/auth/youtube.readonly"));

    private final MainActivity activity;
    private int asking;

    GoogleAccount(MainActivity activity) {
        this.activity = activity;
    }

    /** @param mayAsk false: answer only if the user already agreed, never show a screen */
    void request(final int id, final boolean mayAsk, String email) {
        AuthorizationRequest.Builder b = AuthorizationRequest.builder().setRequestedScopes(SCOPES);
        if (email != null && !email.isEmpty()) {
            b.setAccount(new Account(email, "com.google"));
        } else if (mayAsk) {
            b.setPrompt(AuthorizationRequest.Prompt.SELECT_ACCOUNT);
        }
        Identity.getAuthorizationClient(activity).authorize(b.build())
                .addOnSuccessListener(activity, new OnSuccessListener<AuthorizationResult>() {
                    @Override
                    public void onSuccess(AuthorizationResult r) {
                        if (!r.hasResolution()) {
                            finish(id, r);
                        } else if (!mayAsk) {
                            activity.googleDone(id, null, "noneplay/needs-user");
                        } else {
                            ask(id, r);
                        }
                    }
                })
                .addOnFailureListener(activity, new OnFailureListener() {
                    @Override
                    public void onFailure(Exception e) {
                        activity.googleDone(id, null, reason(e));
                    }
                });
    }

    private void ask(int id, AuthorizationResult r) {
        if (asking != 0) activity.googleDone(asking, null, "noneplay/cancelled");
        asking = id;
        try {
            activity.startIntentSenderForResult(r.getPendingIntent().getIntentSender(), REQUEST, null, 0, 0, 0);
        } catch (IntentSender.SendIntentException e) {
            asking = 0;
            activity.googleDone(id, null, "noneplay/unknown");
        }
    }

    void answered(Intent data) {
        int id = asking;
        asking = 0;
        if (id == 0) return;
        if (data == null) {
            activity.googleDone(id, null, "noneplay/cancelled");
            return;
        }
        try {
            finish(id, Identity.getAuthorizationClient(activity).getAuthorizationResultFromIntent(data));
        } catch (ApiException e) {
            activity.googleDone(id, null, reason(e));
        }
    }

    private void finish(int id, AuthorizationResult r) {
        String token = r.getAccessToken();
        activity.googleDone(id, token, token == null ? "noneplay/unknown" : null);
    }

    private static String reason(Exception e) {
        int code = e instanceof ApiException ? ((ApiException) e).getStatusCode() : 0;
        Log.w("NonePlay", "Google sign-in: " + code + " " + e.getMessage());
        String m = String.valueOf(e.getMessage()).toUpperCase(java.util.Locale.ROOT);
        if (code == CommonStatusCodes.CANCELED) return "noneplay/cancelled";
        if (code == CommonStatusCodes.NETWORK_ERROR) return "auth/network-request-failed";
        if (code == CommonStatusCodes.DEVELOPER_ERROR || m.contains("UNREGISTERED")) return "noneplay/not-registered";
        return "noneplay/unknown-" + code;
    }
}
