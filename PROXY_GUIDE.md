# 🔄 Proxy Management Guide

This guide explains how to get, manage, and use free proxies for your web scraping project.

## 🚀 Quick Start

### 1. **Fetch Working Proxies**
```bash
npm run proxies:fetch
```
This will:
- Fetch proxies from multiple free sources
- Test each proxy for functionality
- Save working proxies to `working_proxies.txt`
- Update your `.env` file automatically

### 2. **Refresh Proxies (Recommended Daily)**
```bash
npm run proxies:refresh
```
This refreshes your proxy list with fresh, tested proxies.

## 📋 Available Commands

| Command | Description |
|---------|-------------|
| `npm run proxies:fetch` | Fetch and test new proxies |
| `npm run proxies:refresh` | Refresh existing proxy list |
| `npm run proxies:update-env` | Update .env file with proxies |

## 🌐 Free Proxy Sources

### **Primary Sources (Automated)**
- **FreeProxyList.net** - Large database of free proxies
- **ProxyScrape API** - Real-time proxy lists

### **Manual Sources**
- **HideMyName** - https://hidemy.name/en/proxy-list/
- **ProxyNova** - https://www.proxynova.com/
- **GitHub Lists** - https://github.com/TheSpeedX/PROXY-List

## ⚙️ Configuration

### **Environment Variables**
Your `.env` file should contain:
```env
HTTP_PROXIES=http://proxy1:port1,http://proxy2:port2,http://proxy3:port3
SOCKS_PROXIES=socks5://proxy1:port1,socks5://proxy2:port2
```

### **Proxy Types Supported**
- **HTTP Proxies** - Most common, good for general web scraping
- **HTTPS Proxies** - Encrypted connections
- **SOCKS5 Proxies** - More secure, works with any protocol

## 🔧 How It Works

### **Proxy Discovery Process**
1. **Fetch** - Scrapes multiple free proxy sources
2. **Test** - Validates each proxy with httpbin.org/ip
3. **Filter** - Removes non-working proxies
4. **Sort** - Orders by response time (fastest first)
5. **Save** - Stores working proxies to file and .env

### **Testing Criteria**
- ✅ Response time < 10 seconds
- ✅ Returns valid IP address
- ✅ No connection errors
- ✅ Proper HTTP response

## 📊 Proxy Statistics

The system tracks:
- **Response Time** - Speed of each proxy
- **Success Rate** - How often proxies work
- **Last Used** - When proxy was last tested
- **Failure Count** - Number of failed requests

## 🛡️ Best Practices

### **1. Rotate Proxies Regularly**
```bash
# Run daily to keep proxies fresh
npm run proxies:refresh
```

### **2. Use Multiple Sources**
The system automatically fetches from multiple sources to ensure variety.

### **3. Monitor Performance**
Check `working_proxies.txt` for proxy performance metrics.

### **4. Backup Working Proxies**
Keep a backup of your working proxy list:
```bash
cp working_proxies.txt working_proxies_backup.txt
```

## 🚨 Troubleshooting

### **No Working Proxies Found**
- Try running the fetch command again
- Check your internet connection
- Some proxy sources may be temporarily down

### **Slow Proxy Performance**
- Run `npm run proxies:refresh` to get faster proxies
- Check the response times in the output
- Consider using fewer proxies but faster ones

### **Proxy Blocked**
- Free proxies get blocked frequently
- Refresh your proxy list more often
- Consider using paid proxy services for production

## 💡 Tips for Better Results

1. **Run Early** - Proxy lists are often updated in the morning
2. **Test Frequently** - Free proxies have short lifespans
3. **Use Multiple** - Rotate between different proxy sources
4. **Monitor Logs** - Check for proxy-related errors in your scraping logs

## 🔄 Automation

### **Cron Job (Linux/Mac)**
Add to your crontab to refresh proxies daily:
```bash
0 6 * * * cd /path/to/your/project && npm run proxies:refresh
```

### **Windows Task Scheduler**
Create a daily task to run:
```cmd
npm run proxies:refresh
```

## 📈 Performance Metrics

Typical results:
- **Discovery Rate**: 300-500 proxies found
- **Success Rate**: 30-40% working proxies
- **Average Response Time**: 200-500ms
- **Refresh Frequency**: Daily recommended

## 🆘 Support

If you encounter issues:
1. Check the logs in `logs/` directory
2. Verify your internet connection
3. Try running the fetch command manually
4. Check if proxy sources are accessible

---

**Remember**: Free proxies are unreliable by nature. For production use, consider paid proxy services like:
- Bright Data (formerly Luminati)
- SmartProxy
- Oxylabs
- ProxyMesh
