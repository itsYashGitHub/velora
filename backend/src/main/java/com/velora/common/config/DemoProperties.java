package com.velora.common.config;

import java.util.Locale;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "velora.demo")
public class DemoProperties {

    private boolean enabled = true;
    private String email = "demo@velora.app";
    private String password = "";
    private String fullName = "Demo Explorer";

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getPassword() {
        return password;
    }

    public void setPassword(String password) {
        this.password = password;
    }

    public String getFullName() {
        return fullName;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
    }

    public String getNormalizedEmail() {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    public boolean isPasswordLoginEnabled() {
        return enabled && password != null && !password.isBlank();
    }

    public boolean isDemoEmail(String candidateEmail) {
        if (!enabled || candidateEmail == null) {
            return false;
        }
        String normalizedDemo = getNormalizedEmail();
        if (normalizedDemo.isEmpty()) {
            return false;
        }
        return normalizedDemo.equals(candidateEmail.trim().toLowerCase(Locale.ROOT));
    }
}
